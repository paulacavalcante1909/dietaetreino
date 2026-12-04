<?php

namespace Tests\Feature\Http\Controllers\Api;

use App\Models\DiaryEntry;
use App\Models\Goal;
use App\Models\Meal;
use App\Models\NotificationSetting;
use App\Models\User;
use App\Models\Weight;
use App\Models\WorkoutSession;
use App\Services\ReminderPlanner;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Tests\TestCase;

class ReviewControllerTest extends TestCase
{
    use LazilyRefreshDatabase;

    private function person(array $data = []): User
    {
        // TMB 1.337–1.353 · sedentária: gasto da fórmula ~1.600
        $user = User::factory()->create(['sex' => 'f', 'birth_date' => '1990-05-01', 'height_cm' => 165, 'objective' => 'lose', 'created_at' => '2026-01-01', ...$data]);
        Goal::forceCreate(['user_id' => $user->id, 'valid_from' => '2026-01-01', 'kcal' => 1600, 'carbs_g' => 160, 'protein_g' => 110, 'fat_g' => 55, 'sodium_mg' => 2000, 'water_ml' => 2000]);

        return $user;
    }

    private function ate(User $user, string $date, float $kcal, float $protein = 110, float $sodium = 1500): void
    {
        $meal = Meal::where('user_id', $user->id)->first() ?? Meal::forceCreate(['user_id' => $user->id, 'name' => 'Almoço']);
        DiaryEntry::forceCreate(['user_id' => $user->id, 'date' => $date, 'meal_id' => $meal->id, 'name' => 'Prato', 'quantity' => 1, 'unit_label' => 'porção', 'amount' => 1, 'base_unit' => 'g', 'kcal' => $kcal, 'carbs' => 0, 'protein' => $protein, 'fat' => 0, 'sodium' => $sodium, 'fiber' => 0]);
    }

    /** Pesagens a cada 3 dias nas últimas 3 semanas, com um ritmo em kg/semana */
    private function weigh(User $user, float $rate, float $start = 66, array $noise = []): void
    {
        foreach (range(0, 21, 3) as $i => $d) {
            Weight::create(['user_id' => $user->id, 'date' => now()->subDays(21 - $d)->toDateString(), 'kg' => round($start + $rate * $d / 7 + ($noise[$i % max(1, count($noise))] ?? 0), 2)]);
        }
    }

    private function types(User $user): array
    {
        return array_column($this->actingAs($user)->getJson('/api/review')->assertOk()->json('insights'), 'type');
    }

    public function test_real_expenditure_compares_what_was_eaten_with_the_scale(): void
    {
        $this->travelTo('2026-12-10 10:00');
        $user = $this->person();
        $this->weigh($user, -0.5);
        foreach (range(1, 14) as $d) {
            $this->ate($user, now()->subDays($d)->toDateString(), 1400);
        }
        $this->ate($user, now()->subDays(15)->toDateString(), 300); // dia incompleto: fora da média

        $real = $this->actingAs($user)->getJson('/api/review')->assertOk()->json('real');
        $this->assertSame('ready', $real['state']);
        $this->assertSame(14, $real['days']);
        $this->assertSame(1400, $real['avg_kcal']);
        $this->assertEqualsWithDelta(1950, $real['real'], 15); // 1.400 + 0,5 × 7.700 ÷ 7
        $this->assertTrue($real['differs']);
        $this->assertNull($real['suggested_kcal']); // 1.950 − 400 ≈ 1.550: perto da meta de 1.600

        // Nada muda sem aceitar
        $formula = $this->getJson('/api/me/energy')->json('energy.get');
        $this->assertFalse($this->getJson('/api/me/energy')->json('energy.calibrated'));

        // Aceitou: vale em todas as telas, e o cartão para de sugerir
        $previous = $this->postJson('/api/real-expenditure')->assertOk()->json('previous');
        $this->assertNull($previous['factor']);
        $this->app['auth']->forgetGuards();
        $this->actingAs($user->fresh());
        $this->assertEqualsWithDelta(1950, $this->getJson('/api/me/energy')->json('energy.get'), 15);
        $this->assertFalse($this->getJson('/api/review')->json('real.differs'));

        // Desfazer
        $this->putJson('/api/real-expenditure', ['factor' => null])->assertOk();
        $this->actingAs($user->fresh());
        $this->assertSame($formula, $this->getJson('/api/me/energy')->json('energy.get'));
    }

    public function test_accepting_also_changes_the_goal_when_it_no_longer_fits(): void
    {
        $this->travelTo('2026-12-10 10:00');
        $user = $this->person();
        $user->goals()->update(['kcal' => 1900]);
        $this->weigh($user, -0.1);
        foreach (range(1, 14) as $d) {
            $this->ate($user, now()->subDays($d)->toDateString(), 1700);
        }
        $r = $this->actingAs($user)->postJson('/api/real-expenditure')->assertOk();
        $r->assertJsonPath('goal_kcal', 1400)->assertJsonPath('previous.goal.kcal', 1900); // ~1.810 − 400
        $this->assertSame(1400, (int) $user->goalFor('2026-12-10')->kcal);
        $this->assertEquals(110, $user->goalFor('2026-12-10')->protein_g);
    }

    public function test_real_expenditure_waits_for_reliable_data(): void
    {
        $this->travelTo('2026-12-10 10:00');
        $few = $this->person();
        $this->actingAs($few)->getJson('/api/review')->assertJsonPath('real.state', 'profile');
        $this->weigh($few, -0.5);
        $this->getJson('/api/review')->assertJsonPath('real.state', 'collecting');
        $this->postJson('/api/real-expenditure')->assertJsonValidationErrors('real');

        $unstable = $this->person();
        $this->weigh($unstable, -0.5, 66, [1.2, -1.2]);
        $lowLog = $this->person();
        $this->weigh($lowLog, 0.6); // "come 900" e ganha peso: falta registro
        foreach (range(1, 14) as $d) {
            $this->ate($unstable, now()->subDays($d)->toDateString(), 1400);
            $this->ate($lowLog, now()->subDays($d)->toDateString(), 900);
        }
        $this->actingAs($unstable)->getJson('/api/review')->assertJsonPath('real.state', 'unstable');
        $this->actingAs($lowLog)->getJson('/api/review')->assertJsonPath('real.state', 'implausible');
    }

    public function test_week_numbers_follow_the_modules(): void
    {
        $this->travelTo('2026-12-10 10:00'); // quinta; a semana começou no domingo, 6
        $user = $this->person();
        $this->weigh($user, -0.5);
        foreach (['2026-12-05', '2026-12-07', '2026-12-08', '2026-12-10'] as $d) {
            $this->ate($user, $d, 1200);
        }
        WorkoutSession::forceCreate(['user_id' => $user->id, 'workout_name' => 'A', 'date' => '2026-12-08', 'started_at' => '2026-12-08 07:00', 'finished_at' => '2026-12-08 08:00', 'duration_seconds' => 3600, 'exercises' => []]);

        $r = $this->actingAs($user)->getJson('/api/review')->assertOk()->json();
        $this->assertSame('2026-12-06', $r['start']);
        $this->assertTrue($r['current']);
        $this->assertEqualsWithDelta(-0.5, $r['weight']['rate_kg_week'], 0.02);
        $this->assertSame([3, 5], [$r['food']['logged_days'], $r['food']['elapsed_days']]);
        $this->assertSame(2, $r['food']['balance']['days']); // hoje ainda não fechou
        $this->assertSame(['days' => 1, 'goal' => 3], $r['workouts']);

        // Semana passada: só números
        $past = $this->getJson('/api/review?start=2026-12-01')->json();
        $this->assertSame(['2026-11-29', false, 1, [], null], [$past['start'], $past['current'], $past['food']['logged_days'], $past['insights'], $past['real']]);

        $user->update(['modules' => ['workouts']]);
        $only = $this->actingAs($user->fresh())->getJson('/api/review')->json();
        $this->assertSame([null, null, null], [$only['weight'], $only['food'], $only['real']]);
    }

    public function test_insights_find_the_weekend_protein_and_salt_and_rest_after_dismissed(): void
    {
        $this->travelTo('2026-12-09 10:00'); // quarta
        $user = $this->person();
        foreach (range(1, 28) as $d) {
            $day = now()->subDays($d);
            $this->ate($user, $day->toDateString(), $day->isWeekend() ? 2100 : 1300, 60, $d === 1 ? 4200 : 1500);
        }
        Weight::create(['user_id' => $user->id, 'date' => '2026-12-06', 'kg' => 65.0]);
        Weight::create(['user_id' => $user->id, 'date' => '2026-12-09', 'kg' => 65.9]);

        $insights = $this->actingAs($user)->getJson('/api/review')->json('insights');
        $this->assertSame(['sodium', 'weekend', 'protein'], array_column($insights, 'type'));
        $this->assertStringContainsString('~800 kcal a mais', $insights[1]['text']);
        $this->assertSame('/progresso?aba=semana', $insights[1]['action']['to']);

        // Dispensada: sai e não vira outra na mesma semana; volta depois de 4 semanas
        $this->postJson('/api/insights/weekend/dismiss')->assertOk();
        $this->assertSame(['sodium', 'protein'], $this->types($user));
        $this->postJson('/api/insights/nada/dismiss')->assertUnprocessable();

        // Quem quer ganhar peso não recebe bronca do fim de semana
        $user->update(['objective' => 'gain']);
        $this->assertNotContains('weekend', $this->types($user->fresh()));
    }

    public function test_sunday_summary_tells_last_week(): void
    {
        $this->travelTo('2026-12-13 10:00'); // domingo
        $user = $this->person();
        $this->weigh($user, -0.5);
        foreach (['2026-12-07', '2026-12-08', '2026-12-09'] as $d) {
            $this->ate($user, $d, 1200);
        }
        $due = function (User $u, array $settings = []) {
            $s = NotificationSetting::for($u);
            $s->update($settings);

            return collect(app(ReminderPlanner::class)->due($u, $s->fresh(), CarbonImmutable::parse('2026-12-13 10:01', 'America/Sao_Paulo')))->firstWhere('type', 'weekly_summary');
        };
        $msg = $due($user);
        $this->assertStringContainsString('−0,5 kg por semana', $msg['body']);
        $this->assertStringContainsString('abaixo do gasto', $msg['body']);
        $this->assertSame('/progresso?aba=resumo&semana=2026-12-06', $msg['url']);
        $this->assertNull($due($user, ['weekly_summary' => false]));
        $this->assertNull($due(User::factory()->create())); // nada registrado: sem aviso
    }
}
