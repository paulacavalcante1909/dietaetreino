<?php

namespace App\Services;

use App\Models\PushSubscription;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Throwable;

/**
 * Notificações do app nativo Android pelo Firebase (FCM HTTP v1).
 * Usa a chave da conta de serviço do Firebase (arquivo JSON fora do repositório, caminho em FCM_CREDENTIALS).
 */
class FcmSender
{
    public function configured(): bool
    {
        return $this->credentials() !== null;
    }

    /**
     * @param  Collection<int, PushSubscription>  $subs
     * @param  array{title: string, body: string, url?: string, tag?: string}  $message
     * @return int Quantos aparelhos receberam
     */
    public function send(Collection $subs, array $message): int
    {
        $creds = $this->credentials();
        if ($subs->isEmpty() || ! $creds) {
            return 0;
        }
        try {
            $token = $this->accessToken($creds);
        } catch (Throwable $e) {
            report($e); // chave inválida ou Google fora do ar: os navegadores continuam recebendo

            return 0;
        }
        $url = "https://fcm.googleapis.com/v1/projects/{$creds['project_id']}/messages:send";

        $ok = 0;
        foreach ($subs as $sub) {
            try {
                $response = Http::withToken($token)->timeout(10)->post($url, ['message' => [
                    'token' => $sub->endpoint,
                    'notification' => ['title' => $message['title'], 'body' => $message['body']],
                    'data' => ['url' => $message['url'] ?? '/'],
                    'android' => [
                        'priority' => 'high',
                        'ttl' => '3600s',
                        'notification' => ['tag' => $message['tag'] ?? 'lembrete', 'icon' => 'ic_stat_notify', 'color' => '#22C55E'],
                    ],
                ]]);
            } catch (ConnectionException $e) {
                report($e);

                continue;
            }

            if ($response->successful()) {
                $ok++;
                $sub->forceFill(['last_used_at' => now()])->save();
            } elseif ($response->status() === 404 || $response->json('error.details.0.errorCode') === 'UNREGISTERED') {
                $sub->delete(); // app desinstalado ou permissão revogada
            } else {
                logger()->warning('FCM falhou', ['status' => $response->status(), 'error' => $response->json('error.message')]);
            }
        }

        return $ok;
    }

    /** @return array{project_id: string, client_email: string, private_key: string}|null */
    private function credentials(): ?array
    {
        $path = config('services.fcm.credentials');
        if (! filled($path) || ! is_readable($path)) {
            return null;
        }
        $json = json_decode((string) file_get_contents($path), true);

        return isset($json['project_id'], $json['client_email'], $json['private_key']) ? $json : null;
    }

    /** Token de acesso do Google (vale 1 h; guardado por 50 min) */
    private function accessToken(array $creds): string
    {
        return Cache::remember('fcm_access_token', now()->addMinutes(50), function () use ($creds) {
            $b64 = fn (string $s) => rtrim(strtr(base64_encode($s), '+/', '-_'), '=');
            $now = time();
            $unsigned = $b64(json_encode(['alg' => 'RS256', 'typ' => 'JWT'])).'.'.$b64(json_encode([
                'iss' => $creds['client_email'],
                'scope' => 'https://www.googleapis.com/auth/firebase.messaging',
                'aud' => 'https://oauth2.googleapis.com/token',
                'iat' => $now,
                'exp' => $now + 3600,
            ]));
            openssl_sign($unsigned, $signature, $creds['private_key'], 'sha256WithRSAEncryption');

            return Http::asForm()->timeout(10)->post('https://oauth2.googleapis.com/token', [
                'grant_type' => 'urn:ietf:params:oauth:grant-type:jwt-bearer',
                'assertion' => $unsigned.'.'.$b64($signature),
            ])->throw()->json('access_token');
        });
    }
}
