<?php

namespace Tests\Feature\Http\Controllers\Api;

use App\Models\User;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Tests\TestCase;

/** Corrida, pedal e caminhada gravadas pelo GPS do app: o percurso vale como a foto do treino. */
class WorkoutRouteTest extends TestCase
{
    use LazilyRefreshDatabase;

    private function recordRun(User $user): array
    {
        return $this->actingAs($user)->postJson('/api/workout-sessions', [
            'workout_name' => 'Corrida',
            'started_at' => '2026-11-25T07:00:00-03:00',
            'finished_at' => '2026-11-25T07:32:00-03:00',
            'exercises' => [['name' => 'Corrida', 'muscle_group' => 'cardio', 'sets' => 1, 'reps' => '30 min', 'sets_done' => 1, 'done' => true, 'distance_km' => 5.2]],
            'route' => ['polyline' => '_p~iF~ps|U_ulLnnqC_mqNvxq`@', 'preview' => '_p~iF~ps|U_mqNvxq`@', 'distance_m' => 5200, 'moving_seconds' => 1800, 'splits' => [350, 345, 340, 352, 338]],
        ])->assertCreated()->json('session');
    }

    public function test_the_route_is_saved_with_the_workout_and_only_the_owner_sees_it_whole(): void
    {
        $this->travelTo('2026-11-25 10:00');
        $ana = User::factory()->create();
        $s = $this->recordRun($ana);

        $this->assertSame(5200, $s['route']['distance_m']);
        $this->assertGreaterThan(0, $s['kcal_burned']); // gasto pela distância
        $this->actingAs($ana)->getJson("/api/workout-sessions/{$s['id']}")
            ->assertJsonPath('session.route.polyline', '_p~iF~ps|U_ulLnnqC_mqNvxq`@')
            ->assertJsonPath('session.route.splits', [350, 345, 340, 352, 338]);
        $this->actingAs(User::factory()->create())->getJson("/api/workout-sessions/{$s['id']}")->assertNotFound();

        $this->actingAs($ana)->postJson('/api/workout-sessions', ['workout_name' => 'X', 'started_at' => '2026-11-25T07:00:00Z', 'finished_at' => '2026-11-25T07:10:00Z', 'exercises' => [['name' => 'Corrida', 'sets' => 1, 'reps' => '10 min', 'sets_done' => 1, 'done' => true]], 'route' => ['distance_m' => 10]])
            ->assertJsonValidationErrors(['route.polyline', 'route.preview']);

        $this->actingAs($ana)->deleteJson("/api/workout-sessions/{$s['id']}")->assertOk();
        $this->assertDatabaseCount('workout_routes', 0);
    }

    public function test_the_route_counts_as_the_photo_in_groups_and_shows_in_stories_and_the_feed(): void
    {
        $this->travelTo('2026-11-25 10:00');
        $ana = User::factory()->create(['name' => 'Ana']);
        $bia = User::factory()->create(['name' => 'Bia']);
        $g = $this->actingAs($ana)->postJson('/api/groups', ['name' => 'Desafio', 'starts_on' => '2026-11-01', 'ends_on' => '2026-11-30'])->json('group');
        $this->actingAs($bia)->postJson('/api/groups/join', ['code' => $g['code']])->assertOk();

        $s = $this->recordRun($bia);
        $this->actingAs($bia)->getJson('/api/groups/postable')->assertJsonPath('sessions.0.route', '_p~iF~ps|U_mqNvxq`@');
        $this->actingAs($bia)->postJson('/api/groups/share', ['session_id' => $s['id'], 'group_ids' => [$g['id']]])->assertOk();

        $board = $this->actingAs($ana)->getJson("/api/groups/{$g['id']}")->json('group.board');
        $this->assertSame([['Bia', 1]], collect($board)->filter(fn ($r) => $r['points'] > 0)->map(fn ($r) => [$r['user']['name'], $r['points']])->values()->all());
        $this->actingAs($ana)->getJson("/api/groups/{$g['id']}/posts")->assertJsonPath('posts.0.route', '_p~iF~ps|U_mqNvxq`@')->assertJsonPath('posts.0.photo_url', null);
        $this->actingAs($ana)->getJson('/api/stories')->assertJsonPath('stories.0.route', '_p~iF~ps|U_mqNvxq`@');
    }
}
