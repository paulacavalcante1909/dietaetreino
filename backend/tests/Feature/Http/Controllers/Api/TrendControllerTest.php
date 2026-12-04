<?php

namespace Tests\Feature\Http\Controllers\Api;

use App\Models\DiaryEntry;
use App\Models\Meal;
use App\Models\User;
use App\Models\Weight;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Tests\TestCase;

class TrendControllerTest extends TestCase
{
    use LazilyRefreshDatabase;

    private function ate(User $user, string $date, float $kcal): void
    {
        $meal = Meal::forceCreate(['user_id' => $user->id, 'name' => 'Almoço']);
        DiaryEntry::forceCreate(['user_id' => $user->id, 'date' => $date, 'meal_id' => $meal->id, 'name' => 'Prato', 'quantity' => 1, 'unit_label' => 'porção', 'amount' => 1, 'base_unit' => 'g', 'kcal' => $kcal, 'carbs' => 0, 'protein' => 0, 'fat' => 0, 'sodium' => 0, 'fiber' => 0]);
    }

    public function test_weight_pace_and_balance_answer_am_i_losing_or_gaining(): void
    {
        $this->travelTo('2026-12-22 10:00');
        $user = User::factory()->create(['sex' => 'f', 'birth_date' => '1990-01-01', 'height_cm' => 165]);
        // 3 semanas perdendo ~0,5 kg por semana
        foreach (range(0, 21, 3) as $d) {
            Weight::create(['user_id' => $user->id, 'date' => now()->subDays(21 - $d)->toDateString(), 'kg' => round(66 - 0.5 * $d / 7, 2)]);
        }
        // Últimos dias comendo pouco (bem abaixo do gasto)
        foreach (range(1, 5) as $d) {
            $this->ate($user, now()->subDays($d)->toDateString(), 1200);
        }
        $this->ate($user, now()->toDateString(), 3000); // hoje não conta (dia em andamento)

        $r = $this->actingAs($user)->getJson('/api/trend')->assertOk()->json();
        $this->assertNull($r['objective']); // sem objetivo nem meta
        $this->assertEqualsWithDelta(-0.5, $r['weight']['rate_kg_week'], 0.05);
        $this->assertSame(5, $r['balance']['days']);
        $this->assertGreaterThan(0, $r['balance']['kcal']); // comeu menos do que gastou
        $this->assertLessThan(0, $r['balance']['rate_kg_week']);
        $this->assertCount(8, $r['weight']['points']);
    }

    public function test_objective_is_chosen_or_comes_from_the_weight_goal(): void
    {
        $this->travelTo('2026-12-02 10:00');
        $user = User::factory()->create(['height_cm' => 165]);
        Weight::create(['user_id' => $user->id, 'date' => '2026-12-02', 'kg' => 52]);

        $this->actingAs($user)->putJson('/api/me/preferences', ['objective' => 'keep'])->assertOk()->assertJsonPath('user.objective', 'keep');
        $this->assertSame('keep', $this->actingAs($user)->getJson('/api/trend')->json('objective'));
        $this->actingAs($user)->putJson('/api/me/preferences', ['objective' => 'fly'])->assertJsonValidationErrors('objective');

        // Meta de peso para ganhar: o objetivo passa a ser ganhar
        $this->actingAs($user)->postJson('/api/weight-goal', ['target_kg' => 55, 'target_date' => '2027-03-01'])->assertOk();
        $this->assertSame('gain', $this->actingAs($user)->getJson('/api/trend')->json('objective'));

        // "Só quero me organizar"
        $this->actingAs($user)->putJson('/api/me/preferences', ['objective' => 'none'])->assertOk();
        $this->actingAs($user->fresh())->getJson('/api/trend')->assertJsonPath('objective', null)->assertJsonPath('objective_answered', true);
        $this->assertNull($this->actingAs($user)->getJson('/api/trend')->json('balance')); // sem refeições
    }
}
