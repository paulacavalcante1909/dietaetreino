<?php

namespace App\Services;

use App\Models\PushSubscription;
use App\Models\User;
use Minishlink\WebPush\Subscription;
use Minishlink\WebPush\WebPush;

/** Envia notificações Web Push para todos os aparelhos inscritos de uma pessoa. */
class PushSender
{
    public function configured(): bool
    {
        return filled(config('services.webpush.public_key')) && filled(config('services.webpush.private_key'));
    }

    /**
     * @param  array{title: string, body: string, url?: string, tag?: string, actions?: array}  $message
     * @return int Quantos aparelhos receberam
     */
    public function send(User $user, array $message): int
    {
        $subs = PushSubscription::where('user_id', $user->id)->get();
        if ($subs->isEmpty() || ! $this->configured()) {
            return 0;
        }

        $push = new WebPush(['VAPID' => [
            'subject' => config('services.webpush.subject'),
            'publicKey' => config('services.webpush.public_key'),
            'privateKey' => config('services.webpush.private_key'),
        ]], ['TTL' => 3600, 'urgency' => 'normal']);

        $payload = json_encode($message, JSON_UNESCAPED_UNICODE);
        foreach ($subs as $sub) {
            $push->queueNotification(Subscription::create([
                'endpoint' => $sub->endpoint,
                'keys' => ['p256dh' => $sub->p256dh, 'auth' => $sub->auth],
            ]), $payload);
        }

        $ok = 0;
        foreach ($push->flush() as $report) {
            $sub = $subs->firstWhere('endpoint', $report->getEndpoint());
            if ($report->isSuccess()) {
                $ok++;
                $sub?->forceFill(['last_used_at' => now()])->save();
            } elseif ($report->isSubscriptionExpired()) {
                $sub?->delete(); // aparelho desinstalou ou revogou a permissão
            } else {
                logger()->warning('Push falhou', ['reason' => $report->getReason()]);
            }
        }

        return $ok;
    }
}
