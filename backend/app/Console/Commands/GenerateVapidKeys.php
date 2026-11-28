<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Minishlink\WebPush\VAPID;

/** Gera as chaves VAPID do Web Push e grava no .env (só se ainda não existirem). */
class GenerateVapidKeys extends Command
{
    protected $signature = 'reminders:vapid';

    protected $description = 'Gera as chaves VAPID (Web Push) no .env, se ainda não existirem';

    public function handle(): int
    {
        $env = base_path('.env');
        $content = file_get_contents($env);
        if (preg_match('/^VAPID_PRIVATE_KEY=.+$/m', $content)) {
            $this->info('Chaves VAPID já existem.');

            return self::SUCCESS;
        }
        $keys = VAPID::createVapidKeys();
        $content = preg_replace('/^VAPID_(PUBLIC|PRIVATE)_KEY=.*\R?/m', '', $content);
        file_put_contents($env, rtrim($content)."\n\n# Lembretes (Web Push)\nVAPID_PUBLIC_KEY={$keys['publicKey']}\nVAPID_PRIVATE_KEY={$keys['privateKey']}\n");
        $this->info('Chaves VAPID criadas no .env.');

        return self::SUCCESS;
    }
}
