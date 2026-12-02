<?php

namespace Tests\Feature\Http\Controllers\Api;

use App\Models\Checkin;
use App\Models\User;
use App\Models\WorkoutSession;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Tests\TestCase;

class StoryControllerTest extends TestCase
{
    use LazilyRefreshDatabase;

    private function shared(User $user, int $groupId, string $date): WorkoutSession
    {
        $s = WorkoutSession::forceCreate(['user_id' => $user->id, 'workout_name' => "Treino {$date}", 'date' => $date, 'started_at' => "$date 07:00", 'finished_at' => "$date 08:00", 'duration_seconds' => 3600, 'exercises' => []]);
        Checkin::forceCreate(['user_id' => $user->id, 'session_id' => $s->id, 'workout_name' => $s->workout_name, 'date' => $date, 'photo_path' => 'checkins/x.jpg']);
        $this->actingAs($user)->postJson('/api/groups/share', ['session_id' => $s->id, 'group_ids' => [$groupId]])->assertOk();

        return $s;
    }

    public function test_each_posted_workout_is_a_story_grouped_by_person(): void
    {
        $this->travelTo('2026-12-02 10:00');
        $ana = User::factory()->create(['name' => 'Ana']);
        $bia = User::factory()->create(['name' => 'Bia']);
        $stranger = User::factory()->create(['name' => 'Cris']);
        $g = $this->actingAs($ana)->postJson('/api/groups', ['name' => 'G', 'starts_on' => '2026-12-01'])->json('group');
        $other = $this->actingAs($stranger)->postJson('/api/groups', ['name' => 'Outro', 'starts_on' => '2026-12-01'])->json('group');
        $this->actingAs($bia)->postJson('/api/groups/join', ['code' => $g['code']]);

        $this->shared($bia, $g['id'], '2026-12-01');
        $latest = $this->shared($bia, $g['id'], '2026-12-02');
        $this->shared($ana, $g['id'], '2026-12-02');
        $this->shared($stranger, $other['id'], '2026-12-02'); // de fora: não aparece

        $stories = $this->actingAs($ana)->getJson('/api/stories')->assertOk()->json('stories');
        $this->assertSame(['Ana', 'Bia', 'Bia'], array_column(array_column($stories, 'user'), 'name')); // eu primeiro; os da Bia se acumulam
        $this->assertSame($latest->id, $stories[2]['session_id']); // do mais antigo para o mais novo
        $this->assertFalse($stories[2]['seen']);

        // Ana vê e reage; Bia vê quem viu e a reação
        $this->actingAs($ana)->postJson("/api/stories/{$latest->id}/view")->assertOk();
        $this->actingAs($ana)->postJson("/api/stories/{$latest->id}/reactions", ['emoji' => '🔥'])->assertJsonPath('active', true);
        $this->assertTrue($this->actingAs($ana)->getJson('/api/stories')->json('stories.2.seen'));

        $viewers = $this->actingAs($bia)->getJson("/api/stories/{$latest->id}/viewers")->assertOk()->json('viewers');
        $this->assertSame('Ana', $viewers[0]['user']['name']);
        $this->assertSame(['🔥'], $viewers[0]['reactions']);
        $this->actingAs($ana)->getJson("/api/stories/{$latest->id}/viewers")->assertNotFound(); // só a dona do treino

        // Quem não está em grupo comigo não vê
        $this->actingAs($stranger)->postJson("/api/stories/{$latest->id}/view")->assertNotFound();
    }

    public function test_story_disappears_after_24_hours_but_stays_in_the_group_feed(): void
    {
        $this->travelTo('2026-12-02 10:00');
        $ana = User::factory()->create(['name' => 'Ana']);
        $bia = User::factory()->create(['name' => 'Bia']);
        $g = $this->actingAs($ana)->postJson('/api/groups', ['name' => 'G', 'starts_on' => '2026-12-01'])->json('group');
        $this->actingAs($bia)->postJson('/api/groups/join', ['code' => $g['code']]);
        $this->shared($bia, $g['id'], '2026-12-02');
        $this->travelTo('2026-12-02 18:00');
        $this->shared($bia, $g['id'], '2026-12-02'); // o segundo não toma o lugar do primeiro

        $this->travelTo('2026-12-03 09:59');
        $this->assertCount(2, $this->actingAs($ana)->getJson('/api/stories')->json('stories'));

        $this->travelTo('2026-12-03 10:01'); // o das 10h passou das 24 h; o das 18h continua
        $this->assertCount(1, $this->actingAs($ana)->getJson('/api/stories')->json('stories'));

        $this->travelTo('2026-12-03 18:01');
        $this->assertSame([], $this->actingAs($ana)->getJson('/api/stories')->json('stories'));
        $this->assertCount(2, $this->actingAs($ana)->getJson("/api/groups/{$g['id']}/posts")->json('posts'));
    }
}
