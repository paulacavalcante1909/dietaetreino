<?php

namespace App\Console\Commands;

use App\Models\NotificationSetting;
use App\Models\PushSubscription;
use App\Models\User;
use App\Services\PushSender;
use App\Services\ReminderPlanner;
use Carbon\CarbonImmutable;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

/** Roda a cada minuto (cron): envia os lembretes que venceram para quem tem aparelho inscrito. */
class SendReminders extends Command
{
    protected $signature = 'reminders:send';

    protected $description = 'Envia os lembretes (refeição, água, treino…) que venceram agora';

    public function handle(ReminderPlanner $planner, PushSender $sender): int
    {
        if (! $sender->configured()) {
            return self::SUCCESS;
        }
        $now = CarbonImmutable::now();

        $userIds = PushSubscription::distinct()->pluck('user_id');
        foreach (User::whereIn('id', $userIds)->cursor() as $user) {
            $settings = NotificationSetting::for($user);
            $due = $planner->due($user, $settings, $now);
            if ($due === []) {
                continue;
            }

            $date = $now->setTimezone($settings->timezone)->toDateString();
            $sentToday = DB::table('notifications_sent')->where('user_id', $user->id)->where('date', $date)->count();

            foreach ($due as $reminder) {
                if ($sentToday >= $settings->daily_limit) {
                    break;
                }
                // Marca antes de enviar: a chave única impede duplicar (mesmo com duas execuções juntas)
                $claimed = DB::table('notifications_sent')->insertOrIgnore([
                    'user_id' => $user->id, 'type' => $reminder['type'], 'key' => $reminder['key'], 'date' => $date, 'sent_at' => now(),
                ]);
                if (! $claimed) {
                    continue;
                }
                $sender->send($user, [...$reminder, 'tag' => $reminder['type']]);
                $sentToday++;
            }
        }

        return self::SUCCESS;
    }
}
