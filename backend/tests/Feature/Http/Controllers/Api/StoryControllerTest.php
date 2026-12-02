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

    public function test_each_person_shows_the_latest_workout_until_the_next_one(): void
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
        $this->assertSame(['Ana', 'Bia'], array_column(array_column($stories, 'user'), 'name')); // eu primeiro
        $this->assertSame($latest->id, $stories[1]['session_id']); // só o mais recente da Bia
        $this->assertFalse($stories[1]['seen']);

        // Ana vê e reage; Bia vê quem viu e a reação
        $this->actingAs($ana)->postJson("/api/stories/{$latest->id}/view")->assertOk();
        $this->actingAs($ana)->postJson("/api/stories/{$latest->id}/reactions", ['emoji' => '🔥'])->assertJsonPath('active', true);
        $this->assertTrue($this->actingAs($ana)->getJson('/api/stories')->json('stories.1.seen'));

        $viewers = $this->actingAs($bia)->getJson("/api/stories/{$latest->id}/viewers")->assertOk()->json('viewers');
        $this->assertSame('Ana', $viewers[0]['user']['name']);
        $this->assertSame(['🔥'], $viewers[0]['reactions']);
        $this->actingAs($ana)->getJson("/api/stories/{$latest->id}/viewers")->assertNotFound(); // só a dona do treino

        // Quem não está em grupo comigo não vê
        $this->actingAs($stranger)->postJson("/api/stories/{$latest->id}/view")->assertNotFound();
    }
}
