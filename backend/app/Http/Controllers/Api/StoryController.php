<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\GroupMember;
use App\Models\GroupPost;
use App\Models\GroupReaction;
use App\Models\User;
use App\Models\WorkoutSession;
use App\Services\GroupNotifier;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/**
 * Stories dos grupos: cada treino postado pelas pessoas dos meus grupos fica 24 h no ar e se acumula
 * no círculo da pessoa (depois some; continua no mural do grupo). Um treino em vários grupos é um story só.
 */
class StoryController extends Controller
{
    public function __construct(private GroupNotifier $notifier) {}

    /** Quanto tempo o story fica no ar */
    public const HOURS = 24;

    public function index(Request $request): JsonResponse
    {
        $me = $request->user();
        $myGroups = $this->myGroupIds($me);
        if ($myGroups->isEmpty()) {
            return response()->json(['stories' => []]);
        }

        // Cada treino postado nos meus grupos nas últimas 24 h (um por treino, mesmo em vários grupos)
        $latest = GroupPost::whereIn('group_id', $myGroups)
            ->where('created_at', '>=', now()->subHours(self::HOURS))
            ->select('session_id', DB::raw('MAX(id) as id'))
            ->groupBy('session_id')
            ->pluck('id');
        $posts = GroupPost::with(['user:id,name,avatar_path', 'session.checkin', 'session.route:id,workout_session_id,preview', 'group:id,name,emoji'])->whereIn('id', $latest)->get();
        $sessionIds = $posts->pluck('session_id');

        // Todos os posts desses treinos nos meus grupos (para "em quais grupos" e as reações)
        $allPosts = GroupPost::with('group:id,name,emoji')->whereIn('session_id', $sessionIds)->whereIn('group_id', $myGroups)->get()->groupBy('session_id');
        $reactions = GroupReaction::whereIn('post_id', $allPosts->flatten()->pluck('id'))->get();
        $seen = DB::table('story_views')->where('user_id', $me->id)->whereIn('session_id', $sessionIds)->pluck('session_id')->flip();
        $views = DB::table('story_views')->whereIn('session_id', $sessionIds)->select('session_id', DB::raw('COUNT(*) as n'))->groupBy('session_id')->pluck('n', 'session_id');

        $stories = $posts->map(function (GroupPost $p) use ($me, $allPosts, $reactions, $seen, $views) {
            $postIds = $allPosts[$p->session_id]->pluck('id');
            $mine = $reactions->whereIn('post_id', $postIds);
            $s = $p->session;

            return [
                'session_id' => $s->id,
                'post_id' => $p->id, // respostas viram comentário neste post (grupo em comum mais recente)
                'posted_at' => $p->created_at,
                'is_me' => $p->user_id === $me->id,
                'seen' => $p->user_id === $me->id || isset($seen[$s->id]),
                'user' => ['id' => $p->user->id, 'name' => $p->user->name, 'avatar_url' => $p->user->avatar_url],
                'workout' => [
                    'name' => $s->workout_name,
                    'duration_seconds' => $s->duration_seconds,
                    'kcal' => (int) round((float) $s->kcal_burned),
                    'km' => round(collect($s->exercises)->sum(fn ($e) => (float) ($e['distance_km'] ?? 0)), 2),
                ],
                'photo_url' => $s->checkin?->photo_url,
                'route' => $s->route?->preview, // percurso do GPS: vale como a foto
                'groups' => $allPosts[$p->session_id]->map(fn (GroupPost $gp) => ['id' => $gp->group->id, 'name' => $gp->group->name, 'emoji' => $gp->group->emoji])->unique('id')->values(),
                'reactions' => collect(GroupReaction::EMOJIS)->map(fn ($e) => [
                    'emoji' => $e,
                    'count' => $mine->where('emoji', $e)->unique('user_id')->count(),
                    'mine' => $mine->where('emoji', $e)->where('user_id', $me->id)->isNotEmpty(),
                ])->values(),
                'views' => $p->user_id === $me->id ? (int) ($views[$s->id] ?? 0) : null,
            ];
        });

        // Agrupado por pessoa: eu primeiro; depois quem tem story que eu não vi (postou por último primeiro);
        // depois quem eu já vi tudo. Dentro da pessoa, do mais antigo para o mais novo (ordem de assistir).
        $sorted = $stories->groupBy(fn ($s) => $s['user']['id'])
            ->sortBy(fn (Collection $items) => [
                $items->first()['is_me'] ? 0 : 1,
                $items->every(fn ($s) => $s['seen']) ? 1 : 0,
                -$items->max(fn ($s) => strtotime((string) $s['posted_at'])),
            ])
            ->flatMap(fn (Collection $items) => $items->sortBy(fn ($s) => [strtotime((string) $s['posted_at']), $s['post_id']])->values())
            ->values();

        return response()->json(['stories' => $sorted]);
    }

    public function view(Request $request, WorkoutSession $session): JsonResponse
    {
        $me = $request->user();
        $this->visible($me, $session);
        if ($session->user_id !== $me->id) {
            DB::table('story_views')->insertOrIgnore(['session_id' => $session->id, 'user_id' => $me->id, 'created_at' => now(), 'updated_at' => now()]);
        }

        return response()->json(['ok' => true]);
    }

    /** Quem viu e quem reagiu (só no meu próprio story) */
    public function viewers(Request $request, WorkoutSession $session): JsonResponse
    {
        abort_unless($session->user_id === $request->user()->id, 404);
        $postIds = GroupPost::where('session_id', $session->id)->pluck('id');
        $reactions = GroupReaction::whereIn('post_id', $postIds)->get()->groupBy('user_id')->map(fn ($r) => $r->pluck('emoji')->unique()->values());
        $viewers = DB::table('story_views')->where('session_id', $session->id)->orderByDesc('created_at')->get();
        $users = User::whereIn('id', $viewers->pluck('user_id'))->get(['id', 'name', 'avatar_path'])->keyBy('id');

        return response()->json(['viewers' => $viewers->map(fn ($v) => [
            'user' => ['id' => $v->user_id, 'name' => $users[$v->user_id]->name ?? '—', 'avatar_url' => ($users[$v->user_id] ?? null)?->avatar_url],
            'viewed_at' => $v->created_at,
            'reactions' => $reactions[$v->user_id] ?? [],
        ])->values()]);
    }

    /** Reação no story: vale em todos os grupos (em comum) onde o treino foi compartilhado */
    public function react(Request $request, WorkoutSession $session): JsonResponse
    {
        $me = $request->user();
        $emoji = $request->validate(['emoji' => ['required', Rule::in(GroupReaction::EMOJIS)]])['emoji'];
        $posts = $this->visible($me, $session);
        $existing = GroupReaction::whereIn('post_id', $posts->pluck('id'))->where('user_id', $me->id)->where('emoji', $emoji)->get();
        if ($existing->isNotEmpty()) {
            $existing->each->delete();

            return response()->json(['active' => false]);
        }
        foreach ($posts as $p) {
            $r = new GroupReaction(['emoji' => $emoji]);
            $r->post_id = $p->id;
            $r->user_id = $me->id;
            $r->save();
        }
        if ($session->user_id !== $me->id) {
            $first = explode(' ', trim($me->name))[0];
            $this->notifier->notify(User::findOrFail($session->user_id), 'group_activity', "{$emoji} {$first} reagiu ao seu treino", $session->workout_name, '/grupos', "react-story-{$session->id}");
        }

        return response()->json(['active' => true]);
    }

    /** @return Collection<int, int> */
    private function myGroupIds(User $user): Collection
    {
        return GroupMember::where('user_id', $user->id)->pluck('group_id');
    }

    /**
     * Posts do treino em grupos em comum comigo (404 se eu não puder ver).
     *
     * @return Collection<int, GroupPost>
     */
    private function visible(User $me, WorkoutSession $session): Collection
    {
        $posts = GroupPost::where('session_id', $session->id)->whereIn('group_id', $this->myGroupIds($me))->get();
        abort_if($posts->isEmpty(), 404);

        return $posts;
    }
}
