<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Third Party Services
    |--------------------------------------------------------------------------
    |
    | This file is for storing the credentials for third party services such
    | as Resend, Postmark, AWS, and more. This file provides the de facto
    | location for this type of information, allowing packages to have
    | a conventional file to locate the various service credentials.
    |
    */

    // Lembretes (Web Push). Chaves: php artisan reminders:vapid
    // App Android: arquivo JSON da conta de serviço do Firebase (fora do repositório)
    'fcm' => [
        'credentials' => env('FCM_CREDENTIALS'),
    ],

    'webpush' => [
        'public_key' => env('VAPID_PUBLIC_KEY'),
        'private_key' => env('VAPID_PRIVATE_KEY'),
        'subject' => env('VAPID_SUBJECT', 'https://dietaetreino.agenciapaulacavalcante.com.br'),
    ],

    // Leitura de fotos: tabela nutricional e prato de comida (Claude, visão + saída estruturada)
    'anthropic' => [
        'key' => env('ANTHROPIC_API_KEY'),
        'model' => env('ANTHROPIC_MODEL', 'claude-haiku-5-5'),
        // Fotos lidas por pessoa por dia (tabela + prato), para o gasto não fugir do controle
        'daily_limit' => (int) env('ANTHROPIC_DAILY_LIMIT', 15),
        // Fotos lidas por dia somando todo mundo (teto de segurança)
        'daily_total' => (int) env('ANTHROPIC_DAILY_TOTAL', 500),
    ],

    'postmark' => [
        'key' => env('POSTMARK_API_KEY'),
    ],

    'resend' => [
        'key' => env('RESEND_API_KEY'),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    'slack' => [
        'notifications' => [
            'bot_user_oauth_token' => env('SLACK_BOT_USER_OAUTH_TOKEN'),
            'channel' => env('SLACK_BOT_USER_DEFAULT_CHANNEL'),
        ],
    ],

];
