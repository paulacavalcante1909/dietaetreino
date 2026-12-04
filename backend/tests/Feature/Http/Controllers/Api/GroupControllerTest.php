<?php

namespace Tests\Feature\Http\Controllers\Api;

use App\Models\Checkin;
use App\Models\Group;
use App\Models\User;
use App\Models\WorkoutSession;
use App\Services\PushSender;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Mockery\MockInterface;
use Tests\TestCase;

class GroupControllerTest extends TestCase
{
    use LazilyRefreshDatabase;

    private function workout(User $user, string $date, int $minutes = 45, bool $photo = true): WorkoutSession
    {
        $s = WorkoutSession::forceCreate(['user_id' => $user->id, 'workout_name' => 'Treino A', 'date' => $date, 'started_at' => "$date 07:00", 'finished_at' => "$date 08:00", 'duration_seconds' => $minutes * 60, 'exercises' => []]);
        if ($photo) {
            Checkin::forceCreate(['user_id' => $user->id, 'session_id' => $s->id, 'workout_name' => 'Treino A', 'date' => $date, 'photo_path' => 'checkins/x.jpg']);
        }

        return $s;
    }

    private function group(User $owner, array $data = []): array
    {
        return $this->actingAs($owner)->postJson('/api/groups', ['name' => 'Desafio de novembro', 'starts_on' => '2026-11-01', 'ends_on' => '2026-11-30', ...$data])
            ->assertCreated()->json('group');
    }

    public function test_create_invite_and_join(): void
    {
        $this->travelTo('2026-11-25 10:00');
        $ana = User::factory()->create(['name' => 'Ana']);
        $bia = User::factory()->create(['name' => 'Bia']);
        $g = $this->group($ana);
        $this->assertSame('owner', $g['role']);
        $this->assertSame(6, strlen($g['code']));

        $this->actingAs($bia)->getJson("/api/groups/invite/{$g['code']}")->assertOk()->assertJsonPath('group.is_member', false)->assertJsonPath('group.members_count', 1);
        $this->actingAs($bia)->getJson("/api/groups/{$g['id']}")->assertNotFound(); // ainda não é membro
        $this->actingAs($bia)->postJson('/api/groups/join', ['code' => strtolower($g['code'])])->assertOk()->assertJsonPath('group.role', 'member');
        $this->actingAs($bia)->getJson('/api/groups')->assertJsonPath('groups.0.members_count', 2);
    }

    public function test_sharing_needs_a_photo_and_scores_at_most_one_point_per_day(): void
    {
        $this->travelTo('2026-11-25 10:00');
        $ana = User::factory()->create(['name' => 'Ana']);
        $bia = User::factory()->create(['name' => 'Bia']);
        $g = $this->group($ana);
        $this->actingAs($bia)->postJson('/api/groups/join', ['code' => $g['code']]);

        $noPhoto = $this->workout($bia, '2026-11-24', photo: false);
        $this->actingAs($bia)->postJson('/api/groups/share', ['session_id' => $noPhoto->id, 'group_ids' => [$g['id']]])->assertJsonValidationErrors('photo');

        // Bia: dois treinos no mesmo dia (1 ponto) + um em outro dia = 2 pontos
        foreach ([$this->workout($bia, '2026-11-24'), $this->workout($bia, '2026-11-24'), $this->workout($bia, '2026-11-25')] as $s) {
            $this->actingAs($bia)->postJson('/api/groups/share', ['session_id' => $s->id, 'group_ids' => [$g['id']]])->assertOk()->assertJsonPath('results.0.ok', true);
        }
        // Ana: 1 ponto
        $this->actingAs($ana)->postJson('/api/groups/share', ['session_id' => $this->workout($ana, '2026-11-25')->id, 'group_ids' => [$g['id']]])->assertOk();

        $board = $this->actingAs($ana)->getJson("/api/groups/{$g['id']}")->json('group.board');
        $this->assertSame(['Bia', 2], [$board[0]['user']['name'], $board[0]['points']]);
        $this->assertSame(['Ana', 1], [$board[1]['user']['name'], $board[1]['points']]);
        $this->assertSame(1, $this->actingAs($ana)->getJson("/api/groups/{$g['id']}")->json('group.me.gap'));
    }

    public function test_out_of_period_and_minimum_minutes_are_rejected(): void
    {
        $this->travelTo('2026-11-25 10:00');
        $ana = User::factory()->create();
        $g = $this->group($ana, ['min_minutes' => 30]);

        $this->actingAs($ana)->postJson('/api/groups/share', ['session_id' => $this->workout($ana, '2026-10-31')->id, 'group_ids' => [$g['id']]])
            ->assertJsonPath('results.0.ok', false)->assertJsonPath('results.0.reason', 'Fora do período do desafio');
        $this->actingAs($ana)->postJson('/api/groups/share', ['session_id' => $this->workout($ana, '2026-11-25', 20)->id, 'group_ids' => [$g['id']]])
            ->assertJsonPath('results.0.ok', false);
    }

    public function test_reactions_and_comments(): void
    {
        $this->travelTo('2026-11-25 10:00');
        $ana = User::factory()->create();
        $bia = User::factory()->create();
        $g = $this->group($ana);
        $this->actingAs($bia)->postJson('/api/groups/join', ['code' => $g['code']]);
        $this->actingAs($ana)->postJson('/api/groups/share', ['session_id' => $this->workout($ana, '2026-11-25')->id, 'group_ids' => [$g['id']]]);
        $post = $this->actingAs($bia)->getJson("/api/groups/{$g['id']}/posts")->json('posts.0');

        $this->actingAs($bia)->postJson("/api/group-posts/{$post['id']}/reactions", ['emoji' => '🔥'])->assertJsonPath('active', true);
        $this->actingAs($bia)->postJson("/api/group-posts/{$post['id']}/comments", ['body' => 'Arrasou!'])->assertOk()->assertJsonPath('comments.0.body', 'Arrasou!');

        $feed = $this->actingAs($ana)->getJson("/api/groups/{$g['id']}/posts")->json('posts.0');
        $this->assertSame(1, collect($feed['reactions'])->firstWhere('emoji', '🔥')['count']);
        $this->assertSame(1, $feed['comments_count']);

        // Dona do grupo pode apagar o comentário de outra pessoa
        $comment = $this->actingAs($ana)->getJson("/api/group-posts/{$post['id']}/comments")->json('comments.0');
        $this->assertTrue($comment['can_delete']);
        $this->actingAs($ana)->deleteJson("/api/group-comments/{$comment['id']}")->assertOk();

        $this->actingAs($bia)->postJson("/api/group-posts/{$post['id']}/reactions", ['emoji' => '🔥'])->assertJsonPath('active', false);
    }

    public function test_leaving_removes_my_posts_and_owner_hands_over_the_group(): void
    {
        $this->travelTo('2026-11-25 10:00');
        $ana = User::factory()->create(['name' => 'Ana']);
        $bia = User::factory()->create(['name' => 'Bia']);
        $g = $this->group($ana);
        $this->actingAs($bia)->postJson('/api/groups/join', ['code' => $g['code']]);
        $this->actingAs($ana)->postJson('/api/groups/share', ['session_id' => $this->workout($ana, '2026-11-25')->id, 'group_ids' => [$g['id']]]);

        $this->actingAs($ana)->postJson("/api/groups/{$g['id']}/leave")->assertOk();

        $group = Group::find($g['id']);
        $this->assertSame($bia->id, $group->owner_id);
        $this->assertSame(0, $group->posts()->count());
        $this->actingAs($bia)->getJson("/api/groups/{$g['id']}")->assertJsonPath('group.role', 'owner');
    }

    public function test_members_are_notified_when_someone_posts_and_when_they_are_overtaken(): void
    {
        $this->travelTo('2026-11-25 10:00');
        $sent = [];
        $this->mock(PushSender::class, function (MockInterface $m) use (&$sent) {
            $m->shouldReceive('send')->andReturnUsing(function (User $to, array $msg) use (&$sent) {
                $sent[] = [$to->name, $msg['title']];

                return 1;
            });
        });

        $ana = User::factory()->create(['name' => 'Ana']);
        $bia = User::factory()->create(['name' => 'Bia']);
        $g = $this->group($ana);
        $this->actingAs($bia)->postJson('/api/groups/join', ['code' => $g['code']]);
        $this->actingAs($ana)->postJson('/api/groups/share', ['session_id' => $this->workout($ana, '2026-11-24')->id, 'group_ids' => [$g['id']]]);

        // Bia: 2 dias de treino -> passa a Ana (1 ponto)
        $this->actingAs($bia)->postJson('/api/groups/share', ['session_id' => $this->workout($bia, '2026-11-24')->id, 'group_ids' => [$g['id']]]);
        $this->actingAs($bia)->postJson('/api/groups/share', ['session_id' => $this->workout($bia, '2026-11-25')->id, 'group_ids' => [$g['id']]]);

        $this->assertContains(['Ana', '🏃 Bia passou você no placar'], $sent);
        $this->assertContains(['Ana', '💪 Bia treinou'], $sent);
        $this->assertNotContains(['Bia', '💪 Bia treinou'], $sent); // quem postou não recebe o próprio aviso
    }

    public function test_owner_chooses_between_one_point_per_day_and_one_per_workout(): void
    {
        $this->travelTo('2026-11-25 10:00');
        $ana = User::factory()->create();
        $g = $this->group($ana);
        foreach ([$this->workout($ana, '2026-11-24'), $this->workout($ana, '2026-11-24'), $this->workout($ana, '2026-11-25')] as $w) {
            $this->actingAs($ana)->postJson('/api/groups/share', ['session_id' => $w->id, 'group_ids' => [$g['id']]]);
        }
        $this->assertSame(2, $this->actingAs($ana)->getJson("/api/groups/{$g['id']}")->json('group.board.0.points'));

        // A dona muda a regra: cada treino conta
        $this->actingAs($ana)->putJson("/api/groups/{$g['id']}", ['scoring' => 'workout'])->assertOk()->assertJsonPath('group.scoring', 'workout');
        $this->assertSame(3, $this->actingAs($ana)->getJson("/api/groups/{$g['id']}")->json('group.board.0.points'));
    }

    public function test_owner_sees_reports_and_can_dismiss_or_remove(): void
    {
        $this->travelTo('2026-11-25 10:00');
        $ana = User::factory()->create();
        $bia = User::factory()->create(['name' => 'Bia']);
        $g = $this->group($ana);
        $this->actingAs($bia)->postJson('/api/groups/join', ['code' => $g['code']]);
        $this->actingAs($bia)->postJson('/api/groups/share', ['session_id' => $this->workout($bia, '2026-11-25')->id, 'group_ids' => [$g['id']]]);
        $post = $this->actingAs($ana)->getJson("/api/groups/{$g['id']}/posts")->json('posts.0');
        $this->actingAs($ana)->postJson("/api/group-posts/{$post['id']}/comments", ['body' => 'comentário ruim']);
        $comment = $this->actingAs($ana)->getJson("/api/group-posts/{$post['id']}/comments")->json('comments.0');

        $this->actingAs($bia)->postJson('/api/group-reports', ['comment_id' => $comment['id'], 'reason' => 'ofensivo'])->assertCreated();
        $this->actingAs($ana)->postJson('/api/group-reports', ['post_id' => $post['id']])->assertCreated();

        $this->actingAs($bia)->getJson("/api/groups/{$g['id']}/reports")->assertForbidden(); // só a dona
        $this->actingAs($ana)->getJson("/api/groups/{$g['id']}")->assertJsonPath('group.reports_count', 2);
        $reports = $this->actingAs($ana)->getJson("/api/groups/{$g['id']}/reports")->assertOk()->json('reports');
        $this->assertSame(['post', 'comment'], array_column($reports, 'kind'));
        $this->assertSame('ofensivo', $reports[1]['reason']);

        // Ignorar o do post; remover o comentário (a denúncia some junto)
        $this->actingAs($ana)->postJson("/api/groups/{$g['id']}/reports/{$reports[0]['id']}/dismiss")->assertOk();
        $this->actingAs($ana)->deleteJson("/api/group-comments/{$comment['id']}")->assertOk();
        $this->actingAs($ana)->getJson("/api/groups/{$g['id']}/reports")->assertJsonCount(0, 'reports');
    }

    public function test_future_group_is_upcoming_not_ended(): void
    {
        $this->travelTo('2026-12-02 10:00');
        $ana = User::factory()->create();
        $this->group($ana, ['name' => 'Janeiro', 'starts_on' => '2027-01-01', 'ends_on' => '2027-01-31']);
        $this->group($ana, ['name' => 'Novembro', 'starts_on' => '2026-11-01', 'ends_on' => '2026-11-30']);
        $this->group($ana, ['name' => 'Dezembro', 'starts_on' => '2026-12-01', 'ends_on' => '2026-12-31']);

        $status = collect($this->actingAs($ana)->getJson('/api/groups')->json('groups'))->pluck('status', 'name')->all();
        $this->assertSame(['Dezembro' => 'active', 'Novembro' => 'ended', 'Janeiro' => 'upcoming'], $status);
    }

    public function test_postable_lists_recent_workouts_with_the_groups_they_can_still_enter(): void
    {
        $this->travelTo('2026-12-02 10:00');
        $ana = User::factory()->create();
        $dez = $this->group($ana, ['name' => 'Dezembro', 'starts_on' => '2026-12-01', 'ends_on' => '2026-12-31']);
        $longo = $this->group($ana, ['name' => 'Longo', 'starts_on' => '2026-12-01', 'ends_on' => '2026-12-31', 'min_minutes' => 60]);
        $this->group($ana, ['name' => 'Janeiro', 'starts_on' => '2027-01-01', 'ends_on' => '2027-01-31']);
        $hoje = $this->workout($ana, '2026-12-02');
        $semFoto = $this->workout($ana, '2026-12-01', photo: false);
        $this->workout($ana, '2026-11-01'); // antigo: fora da lista

        $this->actingAs($ana)->postJson('/api/groups/share', ['session_id' => $hoje->id, 'group_ids' => [$dez['id']]])->assertOk();

        $sessions = collect($this->actingAs($ana)->getJson('/api/groups/postable')->assertOk()->json('sessions'))->keyBy('id');
        $this->assertSame([$hoje->id, $semFoto->id], $sessions->keys()->all());
        $this->assertSame([$dez['id']], $sessions[$hoje->id]['group_ids']);
        $this->assertSame([], $sessions[$hoje->id]['open_ids']); // Longo pede 60 min; Janeiro ainda não começou
        $this->assertSame([$dez['id']], $sessions[$semFoto->id]['open_ids']);
        $this->assertNull($sessions[$semFoto->id]['photo_url']);
        $this->assertNotContains($longo['id'], $sessions[$semFoto->id]['open_ids']);

        $this->actingAs($ana)->getJson("/api/workout-sessions/{$semFoto->id}/groups")->assertJsonPath('open_ids', [$dez['id']]);
    }

    public function test_joining_a_group_turns_the_groups_module_on(): void
    {
        $this->travelTo('2026-11-25 10:00');
        $g = $this->group(User::factory()->create());
        $bia = User::factory()->create(['modules' => ['food']]);

        $this->actingAs($bia)->postJson('/api/groups/join', ['code' => $g['code']])->assertOk();
        $this->assertSame(['food', 'workouts', 'groups'], $bia->fresh()->modules);

        // Conta antiga (tudo ligado) continua como está
        $cris = User::factory()->create();
        $this->actingAs($cris)->postJson('/api/groups/join', ['code' => $g['code']])->assertOk();
        $this->assertNull($cris->fresh()->modules);
    }
}
