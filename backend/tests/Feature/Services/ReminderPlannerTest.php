<?php

namespace Tests\Feature\Services;

use App\Models\DiaryEntry;
use App\Models\Food;
use App\Models\Goal;
use App\Models\NotificationSetting;
use App\Models\User;
use App\Models\WaterLog;
use App\Models\WorkoutSession;
use App\Services\ReminderPlanner;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Tests\TestCase;

class ReminderPlannerTest extends TestCase
{
    use LazilyRefreshDatabase;

    private function due(User $user, string $at, array $settings = []): array
    {
        $s = NotificationSetting::for($user);
        $s->update($settings);

        return app(ReminderPlanner::class)->due($user, $s->fresh(), CarbonImmutable::parse($at, 'America/Sao_Paulo'));
    }

    private function types(array $due): array
    {
        return array_column($due, 'type');
    }

    private function lunch(User $user)
    {
        return $user->meals()->where('name', 'Almoço')->first();
    }

    public function test_meal_reminder_comes_ten_minutes_before_only_if_not_logged(): void
    {
        $user = User::factory()->create();
        $lunch = $this->lunch($user);
        $lunch->update(['time' => '12:00']);

        $due = $this->due($user, '2026-11-25 11:50');
        $this->assertContains('meal', $this->types($due));
        $this->assertStringContainsString('Almoço em 10 min', $due[array_search('meal', $this->types($due))]['title']);

        $food = Food::forceCreate(['source' => 'taco', 'name' => 'Arroz', 'base_qty' => 100, 'base_unit' => 'g', 'kcal' => 130, 'carbs' => 28, 'protein' => 2.5, 'fat' => 0.3, 'sodium' => 1]);
        $entry = (new DiaryEntry(['date' => '2026-11-25', 'meal_id' => $lunch->id]))->fillFromFood($food, 100, null);
        $entry->user_id = $user->id;
        $entry->save();

        $this->assertNotContains('meal', $this->types($this->due($user, '2026-11-25 11:50')));
    }

    public function test_missed_meal_comes_one_hour_later(): void
    {
        $user = User::factory()->create();
        $this->lunch($user)->update(['time' => '12:00']);

        $this->assertContains('missed_meal', $this->types($this->due($user, '2026-11-25 13:01')));
        $this->assertNotContains('missed_meal', $this->types($this->due($user, '2026-11-25 13:01', ['missed_meal' => false])));
    }

    public function test_water_only_when_behind_the_expected_amount(): void
    {
        $user = User::factory()->create();
        Goal::forceCreate(['user_id' => $user->id, 'valid_from' => '2026-01-01', 'kcal' => 2000, 'carbs_g' => 200, 'protein_g' => 120, 'fat_g' => 60, 'sodium_mg' => 2000, 'water_ml' => 2000]);
        $drink = function (int $ml) use ($user) {
            $w = new WaterLog(['date' => '2026-11-25', 'ml' => $ml]);
            $w->user_id = $user->id;
            $w->save();
        };

        $drink(800); // 40% às 16h (esperado ~64%)
        $due = $this->due($user, '2026-11-25 16:00');
        $this->assertContains('water', $this->types($due));
        $water = $due[array_search('water', $this->types($due))];
        $this->assertSame('Faltam 1,2 L para sua meta de água 💧', $water['title']);
        $this->assertCount(2, $water['actions']);

        $drink(600); // 70%
        $this->assertNotContains('water', $this->types($this->due($user, '2026-11-25 16:00')));
    }

    public function test_workout_reminder_at_fixed_time_unless_already_trained(): void
    {
        $user = User::factory()->create();
        $settings = ['workout' => true, 'workout_time' => '18:30', 'workout_lead' => 10];

        $this->assertContains('workout', $this->types($this->due($user, '2026-11-25 18:20', $settings)));

        WorkoutSession::forceCreate(['user_id' => $user->id, 'workout_name' => 'Treino A', 'date' => '2026-11-25', 'started_at' => '2026-11-25 07:00', 'finished_at' => '2026-11-25 08:00', 'duration_seconds' => 3600, 'exercises' => []]);
        $this->assertNotContains('workout', $this->types($this->due($user, '2026-11-25 18:20', $settings)));
    }

    public function test_quiet_hours_block_everything(): void
    {
        $user = User::factory()->create();
        $this->lunch($user)->update(['time' => '12:00']);

        $this->assertSame([], $this->due($user, '2026-11-25 11:50', ['quiet_start' => '11:00', 'quiet_end' => '13:00']));
    }

    public function test_weekly_weigh_in_on_the_chosen_day(): void
    {
        $user = User::factory()->create();

        // 2026-11-23 é segunda-feira (padrão: segunda 08:00)
        $this->assertContains('weigh_in', $this->types($this->due($user, '2026-11-23 08:02')));
        $this->assertNotContains('weigh_in', $this->types($this->due($user, '2026-11-24 08:02')));
    }

    public function test_streak_at_risk_at_8pm(): void
    {
        $user = User::factory()->create();
        foreach (['2026-11-23', '2026-11-24'] as $d) {
            WorkoutSession::forceCreate(['user_id' => $user->id, 'workout_name' => 'Treino', 'date' => $d, 'started_at' => "$d 07:00", 'finished_at' => "$d 08:00", 'duration_seconds' => 3600, 'exercises' => []]);
        }

        $due = $this->due($user, '2026-11-25 20:00');
        $this->assertContains('streak', $this->types($due));
        $this->assertSame('Mantenha 2 dias seguidos 🔥', $due[array_search('streak', $this->types($due))]['title']);
    }

    public function test_turned_off_modules_send_no_reminders(): void
    {
        $user = User::factory()->create(['modules' => ['weight']]);
        $this->lunch($user)->update(['time' => '12:00']);
        $workout = ['workout' => true, 'workout_time' => '18:30', 'workout_lead' => 0];
        $weigh = ['weigh_in' => true, 'weigh_day' => 3, 'weigh_time' => '08:00'];

        $this->assertSame([], $this->types($this->due($user, '2026-11-25 11:50')));
        $this->assertSame([], $this->types($this->due($user, '2026-11-25 18:30', $workout)));
        $this->assertContains('weigh_in', $this->types($this->due($user, '2026-11-25 08:00', $weigh))); // quarta

        $user->update(['modules' => ['food', 'workouts']]);
        $this->assertContains('meal', $this->types($this->due($user, '2026-11-25 11:50')));
        $this->assertContains('workout', $this->types($this->due($user, '2026-11-25 18:30', $workout)));
        $this->assertNotContains('weigh_in', $this->types($this->due($user, '2026-11-25 08:00', $weigh)));
    }
}
