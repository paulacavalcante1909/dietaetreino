<?php

namespace Tests\Feature\Http\Controllers\Api;

use App\Models\Food;
use App\Models\User;
use App\Models\WorkoutSession;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Tests\TestCase;

class StatsControllerTest extends TestCase
{
    use LazilyRefreshDatabase;

    public function test_foods_ranks_what_was_eaten_most_with_its_nutrients(): void
    {
        $this->travelTo('2026-11-25 12:00:00');
        $user = User::factory()->create();
        $meal = $user->meals()->first();
        $bread = $this->food('Pão francês', 300, 58, 8, 3, 650);
        $chicken = $this->food('Frango grelhado', 160, 0, 32, 3, 60);
        $add = fn (string $date, Food $f, float $g) => $this->actingAs($user)->postJson('/api/entries', ['date' => $date, 'meal_id' => $meal->id, 'food_id' => $f->id, 'quantity' => $g])->assertCreated();

        $add('2026-11-24', $bread, 100);
        $add('2026-11-25', $bread, 100);
        $add('2026-11-25', $chicken, 150);
        $add('2026-10-01', $chicken, 150); // fora dos 30 dias

        $this->actingAs($user)->getJson('/api/stats/foods?days=30')
            ->assertOk()
            ->assertJsonPath('logged_days', 2)
            ->assertJsonPath('foods.0.name', 'Pão francês')
            ->assertJsonPath('foods.0.times', 2)
            ->assertJsonPath('foods.0.kcal', 600)
            ->assertJsonPath('foods.1.protein', 48)
            ->assertJsonPath('totals.sodium', 1390);
    }

    private function food(string $name, float $kcal, float $carbs, float $protein, float $fat, float $sodium): Food
    {
        return Food::forceCreate(['source' => 'taco', 'name' => $name, 'base_qty' => 100, 'base_unit' => 'g', 'kcal' => $kcal, 'carbs' => $carbs, 'protein' => $protein, 'fat' => $fat, 'sodium' => $sodium]);
    }

    public function test_training_home_shows_the_week_recent_workouts_and_records(): void
    {
        $this->travelTo('2026-12-10 10:00'); // quinta
        $user = User::factory()->create(['weekly_workout_goal' => 4]);
        $train = fn (string $date, array $loads, int $min = 40) => WorkoutSession::forceCreate(['user_id' => $user->id, 'workout_name' => "T {$date}", 'date' => $date, 'started_at' => "$date 07:00", 'finished_at' => "$date 08:00", 'duration_seconds' => $min * 60,
            'exercises' => [['name' => 'Supino', 'sets' => 3, 'reps' => '10', 'sets_done' => 3, 'done' => true, 'loads' => $loads]]]);
        $train('2026-09-01', [20, 20, null]);
        $train('2026-12-01', [22, 24, 24], 30); // semana passada, até quinta
        $train('2026-12-05', [20, 20, 20], 50); // sábado passado: depois do mesmo ponto da semana
        $train('2026-12-09', [26, 26, 25]);
        $train('2026-12-10', [25, 25, 25]);

        $r = $this->actingAs($user)->getJson('/api/stats/training')->assertOk()->json();
        $this->assertSame(['2026-12-10', '2026-12-09'], $r['trained']);
        $this->assertSame([2, 4, 80, 30], [$r['streak'], $r['weekly_goal'], $r['minutes'], $r['minutes_before']]);
        $this->assertSame(['T 2026-12-10', 'T 2026-12-09', 'T 2026-12-05'], array_column($r['recent'], 'name'));
        $this->assertEquals([['name' => 'Supino', 'kg' => 26, 'before' => 20, 'date' => '2026-12-09']], $r['records']);
    }
}
