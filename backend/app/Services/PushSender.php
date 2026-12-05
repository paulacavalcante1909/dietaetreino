<?php

namespace App\Services;

use App\Models\PushSubscription;
use App\Models\User;
use Minishlink\WebPush\Subscription;
use Minishlink\WebPush\WebPush;

/** Envia as notificações para todos os aparelhos inscritos de uma pessoa: navegadores (Web Push) e app Android (Firebase). */
class PushSender
{
    public function __construct(private FcmSender $fcm) {}

    public function configured(): bool
    {
        return $this->webConfigured() || $this->fcm->configured();
    }

    public function webConfigured(): bool
    {
        return filled(config('services.webpush.public_key')) && filled(config('services.webpush.private_key'));
    }

    public function nativeConfigured(): bool
    {
        return $this->fcm->configured();
    }

    /**
     * @param  array{title: string, body: string, url?: string, tag?: string, actions?: array}  $message
     * @return int Quantos aparelhos receberam
     */
    public function send(User $user, array $message): int
    {
        [$native, $subs] = PushSubscription::where('user_id', $user->id)->get()->partition(fn ($sub) => $sub->kind === 'fcm');
        $ok = $this->fcm->send($native, $message);
        if ($subs->isEmpty() || ! $this->webConfigured()) {
            return $ok;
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
