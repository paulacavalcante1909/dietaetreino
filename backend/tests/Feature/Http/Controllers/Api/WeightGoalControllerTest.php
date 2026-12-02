<?php

namespace Tests\Feature\Http\Controllers\Api;

use App\Models\Goal;
use App\Models\User;
use App\Models\Weight;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Tests\TestCase;

class WeightGoalControllerTest extends TestCase
{
    use LazilyRefreshDatabase;

    private function weigh(User $user, string $date, float $kg): void
    {
        Weight::create(['user_id' => $user->id, 'date' => $date, 'kg' => $kg]);
    }

    public function test_preview_shows_what_the_goal_asks_for(): void
    {
        $this->travelTo('2026-12-02 10:00');
        $user = User::factory()->create(['height_cm' => 165]);
        $this->weigh($user, '2026-12-02', 64.2);

        $plan = $this->actingAs($user)->postJson('/api/weight-goal/preview', ['target_kg' => 60, 'target_date' => '2027-01-27'])->assertOk()->json('plan');
        $this->assertSame('lose', $plan['direction']);
        $this->assertEquals(-4.2, $plan['delta_kg']);
        $this->assertEquals(8.0, $plan['weeks']);
        $this->assertSame('hard', $plan['level']); // 0,82% do peso por semana: puxado (ok vai até 0,75%)
        $this->assertSame(-580, $plan['kcal_day']); // −0,525 kg/semana × 7.700 ÷ 7

        // Rápido demais: sugere uma data realista
        $fast = $this->actingAs($user)->postJson('/api/weight-goal/preview', ['target_kg' => 60, 'target_date' => '2026-12-30'])->json('plan');
        $this->assertSame('no', $fast['level']);
        $this->assertNotNull($fast['suggested_date']);
    }

    public function test_goal_below_healthy_weight_is_refused_and_gaining_is_allowed(): void
    {
        $this->travelTo('2026-12-02 10:00');
        $user = User::factory()->create(['height_cm' => 165]);
        $this->weigh($user, '2026-12-02', 52);

        $this->actingAs($user)->postJson('/api/weight-goal', ['target_kg' => 48, 'target_date' => '2027-03-01'])->assertJsonValidationErrors('target_kg');
        $this->actingAs($user)->postJson('/api/weight-goal', ['target_kg' => 55, 'target_date' => '2027-03-01'])->assertOk()->assertJsonPath('goal.target_kg', 55);
        $this->assertSame('gain', $this->actingAs($user)->postJson('/api/weight-goal/preview', ['target_kg' => 55, 'target_date' => '2027-03-01'])->json('plan.direction'));
    }

    public function test_verdict_follows_the_weight_trend(): void
    {
        $this->travelTo('2026-11-01 10:00');
        $user = User::factory()->create();
        $this->weigh($user, '2026-11-01', 64.0);
        $this->actingAs($user)->postJson('/api/weight-goal', ['target_kg' => 60, 'target_date' => '2027-01-31'])->assertOk()->assertJsonPath('status.verdict', 'few_data');

        // Perdendo ~0,5 kg por semana durante 3 semanas: no ritmo
        foreach (range(1, 21) as $d) {
            $this->weigh($user, now()->addDays($d)->toDateString(), round(64.0 - 0.07 * $d, 2));
        }
        $this->travelTo('2026-11-22 10:00');
        $status = $this->actingAs($user)->getJson('/api/weight-goal')->json('status');
        $this->assertSame('on_track', $status['verdict']);
        $this->assertLessThan(0, $status['rate_kg_week']);

        // Parou de perder: devagar, com sugestão de calorias a menos
        foreach (range(22, 42) as $d) {
            $this->weigh($user, CarbonImmutableHelper::date('2026-11-01', $d), 62.6);
        }
        $this->travelTo('2026-12-12 10:00');
        Goal::forceCreate(['user_id' => $user->id, 'valid_from' => '2026-01-01', 'kcal' => 2000, 'carbs_g' => 200, 'protein_g' => 120, 'fat_g' => 60, 'sodium_mg' => 2000, 'water_ml' => 2000]);
        $slow = $this->actingAs($user)->getJson('/api/weight-goal')->json('status');
        $this->assertSame('slow', $slow['verdict']);
        $this->assertLessThan(0, $slow['kcal_day']);
        $this->assertLessThan(2000, $slow['suggested_kcal']);
    }

    public function test_apply_calories_keeps_protein_and_returns_previous_for_undo(): void
    {
        $user = User::factory()->create();
        Goal::forceCreate(['user_id' => $user->id, 'valid_from' => '2026-01-01', 'kcal' => 2000, 'carbs_g' => 200, 'protein_g' => 120, 'fat_g' => 60, 'sodium_mg' => 2000, 'water_ml' => 2000]);

        $r = $this->actingAs($user)->postJson('/api/weight-goal/apply-calories', ['kcal' => 1800])->assertOk();
        $this->assertSame(1800, $r->json('goal.kcal'));
        $this->assertEquals(120, $r->json('goal.protein_g'));
        $this->assertLessThan(200, $r->json('goal.carbs_g'));
        $this->assertSame(2000, $r->json('previous.kcal'));
    }
}

final class CarbonImmutableHelper
{
    public static function date(string $from, int $days): string
    {
        return CarbonImmutable::parse($from)->addDays($days)->toDateString();
    }
}
