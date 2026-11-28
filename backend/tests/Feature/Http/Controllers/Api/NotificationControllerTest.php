<?php

namespace Tests\Feature\Http\Controllers\Api;

use App\Models\PushSubscription;
use App\Models\User;
use App\Services\PushSender;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\URL;
use Mockery\MockInterface;
use Tests\TestCase;

class NotificationControllerTest extends TestCase
{
    use LazilyRefreshDatabase;

    private function subscribe(User $user, string $endpoint = 'https://fcm.googleapis.com/fcm/send/abc'): void
    {
        $this->actingAs($user)->postJson('/api/push/subscriptions', [
            'endpoint' => $endpoint, 'keys' => ['p256dh' => 'key', 'auth' => 'auth'], 'timezone' => 'America/Sao_Paulo',
        ])->assertCreated();
    }

    public function test_settings_have_sensible_defaults_and_can_be_changed(): void
    {
        $user = User::factory()->create();

        $this->actingAs($user)->getJson('/api/notifications/settings')
            ->assertOk()
            ->assertJsonPath('settings.meals', true)
            ->assertJsonPath('settings.water_times', ['10:00', '13:00', '16:00', '19:00'])
            ->assertJsonPath('settings.workout', false)
            ->assertJsonPath('settings.night_summary', false);

        $this->actingAs($user)->putJson('/api/notifications/settings', ['workout' => true, 'workout_time' => '18:30', 'water_times' => ['16:00', '10:00']])
            ->assertOk()
            ->assertJsonPath('settings.workout_time', '18:30')
            ->assertJsonPath('settings.water_times', ['10:00', '16:00']);

        $this->actingAs($user)->putJson('/api/notifications/settings', ['workout_time' => '25:00'])->assertJsonValidationErrors('workout_time');
    }

    public function test_device_subscribes_once_and_unsubscribes(): void
    {
        $user = User::factory()->create();
        $this->subscribe($user);
        $this->subscribe($user); // mesmo aparelho: não duplica
        $this->assertSame(1, PushSubscription::where('user_id', $user->id)->count());

        $this->actingAs($user)->deleteJson('/api/push/subscriptions', ['endpoint' => 'https://fcm.googleapis.com/fcm/send/abc'])->assertOk();
        $this->assertSame(0, PushSubscription::count());
    }

    public function test_quick_water_needs_a_valid_signature(): void
    {
        $user = User::factory()->create();
        $url = URL::temporarySignedRoute('water.quick', now()->addHours(3), ['user' => $user->id, 'date' => '2026-11-25', 'ml' => 250], absolute: false);

        $this->postJson($url)->assertCreated();
        $this->assertSame(250, (int) $user->waterLogs()->sum('ml'));

        $this->postJson("/api/water/quick?user={$user->id}&date=2026-11-25&ml=500")->assertForbidden();
    }

    public function test_test_notification_without_devices_explains_what_to_do(): void
    {
        config(['services.webpush.public_key' => 'pub', 'services.webpush.private_key' => 'priv']);

        $this->actingAs(User::factory()->create())->postJson('/api/notifications/test')->assertUnprocessable();
    }

    public function test_reminders_command_sends_each_reminder_only_once(): void
    {
        $this->travelTo(CarbonImmutable::parse('2026-11-25 11:51', 'America/Sao_Paulo'));
        $user = User::factory()->create();
        $user->meals()->where('name', 'Almoço')->update(['time' => '12:00']);
        $this->subscribe($user);

        $this->mock(PushSender::class, function (MockInterface $m) {
            $m->shouldReceive('configured')->andReturnTrue();
            $m->shouldReceive('send')->once()->withArgs(fn ($u, $msg) => $msg['type'] === 'meal')->andReturn(1);
        });

        $this->artisan('reminders:send')->assertSuccessful();
        $this->travel(1)->minutes();
        $this->artisan('reminders:send')->assertSuccessful(); // mesma janela: não repete
    }
}
