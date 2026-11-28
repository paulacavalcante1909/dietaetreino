<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// Lembretes: o cron do servidor chama "schedule:run" a cada minuto
Schedule::command('reminders:send')->everyMinute()->withoutOverlapping(5);
