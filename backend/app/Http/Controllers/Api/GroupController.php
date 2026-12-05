<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Group;
use App\Models\GroupComment;
use App\Models\GroupMember;
use App\Models\GroupPost;
use App\Models\GroupReaction;
use App\Models\User;
use App\Models\WorkoutSession;
use App\Services\GroupBoard;
use App\Services\GroupNotifier;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/** Grupos: criar, convidar/entrar, sair, placar, mural (reações, comentários, denúncias) e compartilhar treinos. */
class GroupController extends Controller
{
    public function __construct(private GroupBoard $board, private GroupNotifier $notifier) {}

    // ---------------------------------------------------------------- grupos

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $groups = Group::whereIn('id', GroupMember::where('user_id', $user->id)->select('group_id'))->latest('id')->get();

        return response()->json(['groups' => $groups->map(fn (Group $g) => $this->summary($g, $user))->values()]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $this->validated($request, creating: true);
        $group = DB::transaction(function () use ($request, $data) {
            $group = new Group($data);
            $group->owner_id = $request->user()->id;
            $group->save();
            $this->addMember($group, $request->user(), 'owner');

            return $group;
        });

        return response()->json(['group' => $this->detail($group->fresh(), $request->user())], 201);
    }

    public function show(Request $request, Group $group): JsonResponse
    {
        $this->member($request, $group);
        $period = $request->query('periodo') === 'mes' ? 'month' : 'all';

        return response()->json(['group' => $this->detail($group, $request->user(), $period)]);
    }

    public function update(Request $request, Group $group): JsonResponse
    {
        $this->owner($request, $group);
        $group->update($this->validated($request, creating: false));

        return response()->json(['group' => $this->detail($group->fresh(), $request->user())]);
    }

    public function destroy(Request $request, Group $group): JsonResponse
    {
        $this->owner($request, $group);
        $group->delete();

        return response()->json(['ok' => true]);
    }

    /** Convite: ver o grupo pelo código antes de entrar */
    public function preview(Request $request, string $code): JsonResponse
    {
        $group = Group::where('code', strtoupper($code))->firstOrFail();

        return response()->json(['group' => [
            ...$group->only('id', 'name', 'emoji', 'description', 'code', 'min_minutes', 'scoring'),
            'starts_on' => $group->starts_on->toDateString(),
            'ends_on' => $group->ends_on?->toDateString(),
            'members_count' => $group->members()->count(),
            'owner' => $group->owner->name,
            'is_member' => (bool) $group->memberOf($request->user()),
        ]]);
    }

    public function join(Request $request): JsonResponse
    {
        $code = strtoupper((string) $request->validate(['code' => ['required', 'string', 'size:6']])['code']);
        $group = Group::where('code', $code)->first() ?? throw ValidationException::withMessages(['code' => 'Código não encontrado. Confira as letras e números.']);
        if (! $group->memberOf($request->user())) {
            $this->addMember($group, $request->user(), 'member');
        }

        return response()->json(['group' => $this->detail($group, $request->user())]);
    }

    /** Sair: meus treinos saem do mural e do placar. O dono passa o grupo adiante (ou o grupo acaba se ficar vazio). */
    public function leave(Request $request, Group $group): JsonResponse
    {
        $me = $this->member($request, $group);
        DB::transaction(function () use ($group, $me) {
            $group->posts()->where('user_id', $me->user_id)->delete();
            $me->delete();
            if ($me->isOwner()) {
                $next = $group->members()->oldest('id')->first();
                if (! $next) {
                    $group->delete();

                    return;
                }
                $next->update(['role' => 'owner']);
                $group->forceFill(['owner_id' => $next->user_id])->save();
            }
        });

        return response()->json(['ok' => true]);
    }

    public function removeMember(Request $request, Group $group, User $user): JsonResponse
    {
        $this->owner($request, $group);
        abort_if($user->id === $request->user()->id, 422, 'Para sair do grupo, use "Sair do grupo".');
        $group->posts()->where('user_id', $user->id)->delete();
        $group->members()->where('user_id', $user->id)->delete();

        return response()->json(['ok' => true]);
    }

    // ---------------------------------------------------------------- compartilhar

    /** Compartilha um treino em vários grupos de uma vez (com foto, ou o percurso do GPS no lugar dela). */
    public function share(Request $request): JsonResponse
    {
        $user = $request->user();
        $data = $request->validate([
            'session_id' => ['required', 'integer'],
            'group_ids' => ['required', 'array', 'min:1'],
            'group_ids.*' => ['integer'],
        ]);
        $session = WorkoutSession::where('user_id', $user->id)->findOrFail($data['session_id']);
        if (! $session->hasProof()) {
            throw ValidationException::withMessages(['photo' => 'Adicione uma foto do treino para postar nos grupos.']);
        }

        $results = [];
        foreach (Group::whereIn('id', $data['group_ids'])->get() as $group) {
            if (! $group->memberOf($user)) {
                continue;
            }
            $date = $session->date->toDateString();
            if (! $group->active($date)) {
                $results[] = ['group_id' => $group->id, 'ok' => false, 'reason' => 'Fora do período do desafio'];

                continue;
            }
            if ($session->duration_seconds < $group->min_minutes * 60) {
                $results[] = ['group_id' => $group->id, 'ok' => false, 'reason' => "Este grupo conta treinos a partir de {$group->min_minutes} min"];

                continue;
            }

            $before = $this->board->board($group);
            $post = GroupPost::where('group_id', $group->id)->where('session_id', $session->id)->first();
            if (! $post) {
                $post = new GroupPost;
                $post->group_id = $group->id;
                $post->user_id = $user->id;
                $post->session_id = $session->id;
                $post->save();
                $this->afterShare($group, $user, $session, $before);
            }
            $results[] = ['group_id' => $group->id, 'ok' => true];
        }

        return response()->json(['results' => $results]);
    }

    /** Em quais grupos este treino já está e em quais ainda pode entrar */
    public function sharedIn(Request $request, WorkoutSession $session): JsonResponse
    {
        abort_unless($session->user_id === $request->user()->id, 404);
        $groups = $this->myGroups($request->user());

        return response()->json([
            'group_ids' => GroupPost::where('session_id', $session->id)->pluck('group_id'),
            'open_ids' => $this->openFor($session, $groups),
        ]);
    }

    /**
     * Treinos recentes (14 dias) para postar pelo story: foto, em quais grupos já está
     * e em quais ainda pode entrar (período do desafio e tempo mínimo).
     */
    public function postable(Request $request): JsonResponse
    {
        $user = $request->user();
        $groups = $this->myGroups($user);
        $sessions = WorkoutSession::where('user_id', $user->id)
            ->whereDate('date', '>=', now()->subDays(13)->toDateString())
            ->with(['checkin', 'route:id,workout_session_id,preview'])
            ->orderByDesc('date')->orderByDesc('finished_at')
            ->limit(30)->get();
        $posted = GroupPost::whereIn('session_id', $sessions->pluck('id'))->get(['session_id', 'group_id'])->groupBy('session_id');

        return response()->json(['sessions' => $sessions->map(fn (WorkoutSession $s) => [
            'id' => $s->id,
            'workout_name' => $s->workout_name,
            'date' => $s->date->toDateString(),
            'duration_seconds' => $s->duration_seconds,
            'kcal_burned' => $s->kcal_burned,
            'photo_url' => $s->checkin?->photo_url,
            'route' => $s->route?->preview,
            'group_ids' => $ids = $posted->get($s->id)?->pluck('group_id')->values()->all() ?? [],
            'open_ids' => $this->openFor($s, $groups, $ids),
        ])->values()]);
    }

    /** @return Collection<int, Group> */
    private function myGroups(User $user)
    {
        return Group::whereIn('id', GroupMember::where('user_id', $user->id)->select('group_id'))->get();
    }

    /** Grupos em que o treino ainda pode entrar */
    private function openFor(WorkoutSession $session, $groups, ?array $done = null): array
    {
        $date = $session->date->toDateString();
        $done ??= GroupPost::where('session_id', $session->id)->pluck('group_id')->all();

        return $groups->filter(fn (Group $g) => ! in_array($g->id, $done) && $g->active($date) && $session->duration_seconds >= $g->min_minutes * 60)
            ->pluck('id')->values()->all();
    }

    // ---------------------------------------------------------------- mural

    public function posts(Request $request, Group $group): JsonResponse
    {
        $me = $this->member($request, $group);
        $before = (int) $request->query('antes', 0);
        $posts = $group->posts()
            ->with(['user:id,name,avatar_path', 'session.checkin', 'session.route:id,workout_session_id,preview'])
            ->withCount('comments')
            ->when($before > 0, fn ($q) => $q->where('id', '<', $before))
            ->orderByDesc('id')->limit(20)->get();
        $reactions = GroupReaction::whereIn('post_id', $posts->pluck('id'))->get()->groupBy('post_id');

        return response()->json([
            'posts' => $posts->map(fn (GroupPost $p) => [
                'id' => $p->id,
                'created_at' => $p->created_at,
                'user' => ['id' => $p->user->id, 'name' => $p->user->name, 'avatar_url' => $p->user->avatar_url],
                'workout' => [
                    'name' => $p->session->workout_name,
                    'date' => $p->session->date->toDateString(),
                    'duration_seconds' => $p->session->duration_seconds,
                    'kcal' => (int) round((float) $p->session->kcal_burned),
                    'km' => round(collect($p->session->exercises)->sum(fn ($e) => (float) ($e['distance_km'] ?? 0)), 2),
                    'exercises' => collect($p->session->exercises)->pluck('name')->take(6)->values(),
                ],
                'photo_url' => $p->session->checkin?->photo_url,
                'route' => $p->session->route?->preview,
                'note' => $p->session->checkin?->note,
                'reactions' => collect(GroupReaction::EMOJIS)->map(fn ($e) => [
                    'emoji' => $e,
                    'count' => ($reactions[$p->id] ?? collect())->where('emoji', $e)->count(),
                    'mine' => ($reactions[$p->id] ?? collect())->where('emoji', $e)->where('user_id', $me->user_id)->isNotEmpty(),
                ])->values(),
                'comments_count' => $p->comments_count,
                'can_delete' => $p->user_id === $me->user_id || $me->isOwner(),
            ])->values(),
        ]);
    }

    public function deletePost(Request $request, GroupPost $post): JsonResponse
    {
        $me = $this->member($request, $post->group);
        abort_unless($post->user_id === $me->user_id || $me->isOwner(), 403);
        $post->delete();

        return response()->json(['ok' => true]);
    }

    public function react(Request $request, GroupPost $post): JsonResponse
    {
        $me = $this->member($request, $post->group);
        $emoji = $request->validate(['emoji' => ['required', Rule::in(GroupReaction::EMOJIS)]])['emoji'];
        $existing = GroupReaction::where('post_id', $post->id)->where('user_id', $me->user_id)->where('emoji', $emoji)->first();
        if ($existing) {
            $existing->delete();
        } else {
            $r = new GroupReaction(['emoji' => $emoji]);
            $r->post_id = $post->id;
            $r->user_id = $me->user_id;
            $r->save();
            if ($post->user_id !== $me->user_id) {
                $this->notifier->notify($post->user, 'group_activity', "{$emoji} {$this->first($request->user())} reagiu ao seu treino", $post->group->name, "/grupos/{$post->group_id}?aba=treinos", "react-{$post->id}");
            }
        }

        return response()->json(['ok' => true, 'active' => ! $existing]);
    }

    public function comments(Request $request, GroupPost $post): JsonResponse
    {
        $me = $this->member($request, $post->group);

        return response()->json(['comments' => $post->comments()->with('user:id,name,avatar_path')->oldest('id')->get()->map(fn (GroupComment $c) => [
            'id' => $c->id,
            'body' => $c->body,
            'created_at' => $c->created_at,
            'user' => ['id' => $c->user->id, 'name' => $c->user->name, 'avatar_url' => $c->user->avatar_url],
            'can_delete' => $c->user_id === $me->user_id || $me->isOwner(),
        ])]);
    }

    public function comment(Request $request, GroupPost $post): JsonResponse
    {
        $me = $this->member($request, $post->group);
        $body = trim((string) $request->validate(['body' => ['required', 'string', 'max:500']])['body']);
        abort_if($body === '', 422);
        $c = new GroupComment(['body' => $body]);
        $c->post_id = $post->id;
        $c->user_id = $me->user_id;
        $c->save();
        if ($post->user_id !== $me->user_id) {
            $this->notifier->notify($post->user, 'group_activity', "💬 {$this->first($request->user())} comentou no seu treino", mb_strimwidth($body, 0, 80, '…'), "/grupos/{$post->group_id}?aba=treinos", "comment-{$post->id}");
        }

        return $this->comments($request, $post);
    }

    public function deleteComment(Request $request, GroupComment $comment): JsonResponse
    {
        $me = $this->member($request, $comment->post->group);
        abort_unless($comment->user_id === $me->user_id || $me->isOwner(), 403);
        $comment->delete();

        return response()->json(['ok' => true]);
    }

    /** Denúncia vai para o dono do grupo, que pode remover */
    public function report(Request $request): JsonResponse
    {
        $data = $request->validate([
            'post_id' => ['required_without:comment_id', 'nullable', 'integer'],
            'comment_id' => ['required_without:post_id', 'nullable', 'integer'],
            'reason' => ['nullable', 'string', 'max:200'],
        ]);
        $post = ! empty($data['comment_id']) ? GroupComment::findOrFail($data['comment_id'])->post : GroupPost::findOrFail($data['post_id']);
        $this->member($request, $post->group);
        DB::table('group_reports')->insert([
            'group_id' => $post->group_id, 'reporter_id' => $request->user()->id,
            'post_id' => empty($data['comment_id']) ? $post->id : null, 'comment_id' => $data['comment_id'] ?? null,
            'reason' => $data['reason'] ?? null, 'created_at' => now(), 'updated_at' => now(),
        ]);
        $this->notifier->notify($post->group->owner, 'group_activity', '⚠️ Denúncia no grupo', "Alguém denunciou um conteúdo em {$post->group->name}. Toque para ver.", "/grupos/{$post->group_id}?aba=sobre", "report-{$post->group_id}");

        return response()->json(['ok' => true], 201);
    }

    /** Denúncias em aberto (só a dona do grupo vê): o conteúdo denunciado para decidir remover ou ignorar */
    public function reports(Request $request, Group $group): JsonResponse
    {
        $this->owner($request, $group);
        $reports = DB::table('group_reports')->where('group_id', $group->id)->whereNull('resolved_at')->orderByDesc('id')->get();
        $posts = GroupPost::with(['user:id,name,avatar_path', 'session.checkin'])->whereIn('id', $reports->pluck('post_id')->filter())->get()->keyBy('id');
        $comments = GroupComment::with('user:id,name,avatar_path')->whereIn('id', $reports->pluck('comment_id')->filter())->get()->keyBy('id');
        $person = fn (User $u) => ['id' => $u->id, 'name' => $u->name, 'avatar_url' => $u->avatar_url];

        return response()->json(['reports' => $reports->map(function ($r) use ($posts, $comments, $person) {
            $post = $r->post_id ? $posts->get($r->post_id) : null;
            $comment = $r->comment_id ? $comments->get($r->comment_id) : null;
            if (! $post && ! $comment) {
                return null; // conteúdo já removido
            }

            return [
                'id' => $r->id,
                'created_at' => $r->created_at,
                'reason' => $r->reason,
                'kind' => $comment ? 'comment' : 'post',
                'target_id' => $comment ? $comment->id : $post->id,
                'author' => $person($comment ? $comment->user : $post->user),
                'text' => $comment ? $comment->body : $post->session->workout_name,
                'photo_url' => $post?->session->checkin?->photo_url,
            ];
        })->filter()->values()]);
    }

    /** Ignorar: a denúncia sai da lista, o conteúdo fica */
    public function dismissReport(Request $request, Group $group, int $report): JsonResponse
    {
        $this->owner($request, $group);
        DB::table('group_reports')->where('group_id', $group->id)->where('id', $report)->update(['resolved_at' => now()]);

        return response()->json(['ok' => true]);
    }

    // ---------------------------------------------------------------- apoio

    private function afterShare(Group $group, User $user, WorkoutSession $session, array $before): void
    {
        $after = $this->board->board($group);
        $pos = fn (array $b, int $id) => collect($b)->firstWhere('user.id', $id)['position'] ?? null;
        $mineBefore = $pos($before, $user->id);
        $mineAfter = $pos($after, $user->id);

        // Quem estava logo à frente e agora ficou atrás
        if ($mineBefore && $mineAfter && $mineAfter < $mineBefore) {
            foreach ($after as $row) {
                $id = $row['user']['id'];
                $was = $pos($before, $id);
                if ($id !== $user->id && $was !== null && $was < $mineBefore && $row['position'] > $mineAfter) {
                    $this->notifier->notify(User::find($id), 'group_overtaken', "🏃 {$this->first($user)} passou você no placar", "{$group->name}: você está em {$row['position']}º. Bora treinar?", "/grupos/{$group->id}", "overtaken-{$group->id}");
                }
            }
        }

        foreach ($group->members()->where('user_id', '!=', $user->id)->with('user')->get() as $m) {
            $this->notifier->notify($m->user, 'group_posts', "{$group->emoji} {$this->first($user)} treinou", "{$session->workout_name} · {$group->name}", "/grupos/{$group->id}?aba=treinos", "post-{$group->id}");
        }
    }

    private function summary(Group $group, User $user): array
    {
        $board = $this->board->board($group, $group->ends_on ? 'all' : 'month');
        $mine = collect($board)->firstWhere('user.id', $user->id);

        return [
            ...$group->only('id', 'name', 'emoji', 'code'),
            'starts_on' => $group->starts_on->toDateString(),
            'ends_on' => $group->ends_on?->toDateString(),
            'active' => $group->active(),
            'status' => $group->status(),
            'members_count' => count($board),
            'my_position' => ($mine['points'] ?? 0) > 0 ? $mine['position'] : null, // sem pontos, sem posição
            'my_points' => $mine['points'] ?? 0,
            'leader' => $board[0]['points'] > 0 ? $board[0] : null,
            'top' => array_values(array_filter(array_slice($board, 0, 3), fn ($r) => $r['points'] > 0)), // pódio do cartão
        ];
    }

    private function detail(Group $group, User $user, string $period = 'all'): array
    {
        $me = $group->memberOf($user);
        $board = $this->board->board($group, $period);
        $mine = collect($board)->firstWhere('user.id', $user->id);
        $ahead = $mine && $mine['position'] > 1 ? $board[$mine['position'] - 2] : null;

        return [
            ...$group->only('id', 'name', 'emoji', 'description', 'code', 'min_minutes', 'scoring', 'owner_id'),
            'reports_count' => $me?->isOwner() ? DB::table('group_reports')->where('group_id', $group->id)->whereNull('resolved_at')->count() : 0,
            'starts_on' => $group->starts_on->toDateString(),
            'ends_on' => $group->ends_on?->toDateString(),
            'active' => $group->active(),
            'status' => $group->status(),
            'role' => $me?->role,
            'period' => $period,
            'board' => $board,
            'me' => $mine ? [...$mine, 'gap' => $ahead ? $ahead['points'] - $mine['points'] : null] : null,
        ];
    }

    private function addMember(Group $group, User $user, string $role): void
    {
        $m = new GroupMember(['role' => $role]);
        $m->group_id = $group->id;
        $m->user_id = $user->id;
        $m->save();
        $user->enableModule('groups'); // quem entra por convite passa a ver a aba Grupos
    }

    private function member(Request $request, Group $group): GroupMember
    {
        return $group->memberOf($request->user()) ?? abort(404);
    }

    private function owner(Request $request, Group $group): GroupMember
    {
        $m = $this->member($request, $group);
        abort_unless($m->isOwner(), 403, 'Só quem criou o grupo pode fazer isso.');

        return $m;
    }

    private function first(User $user): string
    {
        return explode(' ', trim($user->name))[0];
    }

    private function validated(Request $request, bool $creating): array
    {
        return $request->validate([
            'name' => [$creating ? 'required' : 'sometimes', 'string', 'max:60'],
            'emoji' => ['sometimes', 'string', 'max:16'],
            'description' => ['sometimes', 'nullable', 'string', 'max:200'],
            'starts_on' => [$creating ? 'required' : 'prohibited', 'date_format:Y-m-d'],
            'ends_on' => ['sometimes', 'nullable', 'date_format:Y-m-d', $creating ? 'after_or_equal:starts_on' : 'after_or_equal:today'],
            'min_minutes' => [$creating ? 'sometimes' : 'prohibited', 'integer', 'between:0,180'],
            'scoring' => ['sometimes', Rule::in(Group::SCORING)], // a dona pode mudar depois: o placar recalcula
        ], ['ends_on.after_or_equal' => 'O fim precisa ser depois do início.']);
    }
}
