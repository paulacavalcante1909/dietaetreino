<?php

namespace Tests\Feature\Http\Controllers\Api;

use App\Models\Food;
use App\Models\NotificationSetting;
use App\Models\User;
use App\Services\ReminderPlanner;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Tests\TestCase;

class FastingControllerTest extends TestCase
{
    use LazilyRefreshDatabase;

    private User $user;

    private Food $food;

    protected function setUp(): void
    {
        parent::setUp();
        $this->user = User::factory()->create();
        $this->food = Food::forceCreate(['source' => 'taco', 'name' => 'Arroz', 'base_qty' => 100, 'base_unit' => 'g', 'kcal' => 130, 'carbs' => 28, 'protein' => 2.5, 'fat' => 0.3, 'sodium' => 1]);
    }

    private function at(string $when): void
    {
        $this->travelTo(CarbonImmutable::parse($when, 'America/Sao_Paulo'));
    }

    /** Registra uma refeição "agora" para a data informada */
    private function eat(string $when, ?string $date = null): void
    {
        $this->at($when);
        $this->actingAs($this->user)->postJson('/api/entries', [
            'date' => $date ?? substr($when, 0, 10), 'meal_id' => $this->user->meals()->value('id'), 'food_id' => $this->food->id, 'quantity' => 100,
        ])->assertCreated();
    }

    private function enable(): void
    {
        $this->actingAs($this->user)->putJson('/api/fasting', ['enabled' => true, 'accept' => true, 'plan' => '16:8', 'window_start' => '12:00'])->assertOk();
    }

    public function test_cannot_enable_without_accepting_the_safety_notice(): void
    {
        $this->actingAs($this->user)->putJson('/api/fasting', ['enabled' => true])->assertJsonValidationErrors('accept');
        $this->enable();
        $this->actingAs($this->user)->getJson('/api/fasting')->assertJsonPath('settings.enabled', true)->assertJsonPath('settings.accepted', true);
    }

    public function test_fast_is_tracked_automatically_from_logged_meals(): void
    {
        $this->at('2026-11-24 08:00');
        $this->enable();
        $this->eat('2026-11-24 20:05');

        // Manhã seguinte: em jejum desde 20:05
        $this->at('2026-11-25 09:00');
        $this->actingAs($this->user)->getJson('/api/fasting')
            ->assertJsonPath('status.state', 'fasting')
            ->assertJsonPath('status.elapsed_minutes', 12 * 60 + 55)
            ->assertJsonPath('status.target_hours', 16);

        // Primeira refeição às 12:10 (na janela): jejum de 16,1 h, meta batida, janela aberta
        $this->eat('2026-11-25 12:10');
        $this->at('2026-11-25 13:00');
        $r = $this->actingAs($this->user)->getJson('/api/fasting')->assertJsonPath('status.state', 'window');
        $this->assertStringStartsWith('2026-11-25T20:00', $r->json('status.window_end'));
        $today = collect($r->json('history'))->firstWhere('date', '2026-11-25');
        $this->assertEquals(16.1, $today['hours']);
        $this->assertTrue($today['met']);
    }

    public function test_late_logged_meal_from_another_day_does_not_break_the_fast(): void
    {
        $this->at('2026-11-24 08:00');
        $this->enable();
        $this->eat('2026-11-24 20:00');
        $this->eat('2026-11-25 08:00', '2026-11-24'); // registrou de manhã a ceia de ontem

        $this->at('2026-11-25 09:00');
        $this->actingAs($this->user)->getJson('/api/fasting')->assertJsonPath('status.elapsed_minutes', 13 * 60);
    }

    public function test_manual_marker_counts_as_having_eaten(): void
    {
        $this->at('2026-11-25 23:00');
        $this->enable();
        $this->actingAs($this->user)->postJson('/api/fasting/markers', ['kind' => 'start', 'at' => '2026-11-25T21:30:00-03:00'])
            ->assertOk()
            ->assertJsonPath('status.state', 'fasting')
            ->assertJsonPath('status.elapsed_minutes', 90);
    }

    public function test_reminder_when_the_fast_goal_is_reached(): void
    {
        $this->at('2026-11-24 08:00');
        $this->enable();
        $this->eat('2026-11-24 20:00');

        $s = NotificationSetting::for($this->user);
        $due = app(ReminderPlanner::class)->due($this->user, $s, CarbonImmutable::parse('2026-11-25 12:01', 'America/Sao_Paulo'));
        $this->assertContains('Jejum de 16 h concluído 🎉', array_column($due, 'title'));
    }
}
