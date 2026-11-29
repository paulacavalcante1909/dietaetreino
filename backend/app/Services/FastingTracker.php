<?php

namespace App\Services;

use App\Models\DiaryEntry;
use App\Models\FastingMarker;
use App\Models\FastingSetting;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;

/**
 * Jejum automático: calculado pelos horários em que a pessoa comeu.
 * - Registro de refeição feito no próprio dia = comeu naquele horário.
 *   (Registro "atrasado", de outro dia, não conta: o horário dele não é o da refeição.)
 * - Marcadores manuais cobrem o que não foi registrado.
 * O jejum de um dia vai do último "comeu" antes dele até o primeiro "comeu" depois das 4h.
 */
class FastingTracker
{
    /** O "dia" do jejum começa às 4h (uma ceia às 0h30 ainda é da noite anterior) */
    private const DAY_START_HOUR = 4;

    /** Sem registro há mais disso, o início do jejum vira o fim da última janela */
    private const MAX_FAST_HOURS = 36;

    /**
     * Horários em que comeu, em ordem.
     *
     * @return Collection<int, CarbonImmutable>
     */
    public function eatTimes(User $user, CarbonImmutable $from, CarbonImmutable $to): Collection
    {
        $tz = config('app.timezone');
        $entries = DiaryEntry::where('user_id', $user->id)
            ->whereBetween('created_at', [$from, $to])
            ->get(['date', 'created_at'])
            ->toBase() // coleção comum: abaixo viram datas, não modelos
            ->filter(fn (DiaryEntry $e) => $e->created_at->setTimezone($tz)->toDateString() === substr((string) $e->getRawOriginal('date'), 0, 10))
            ->map(fn (DiaryEntry $e) => CarbonImmutable::parse($e->created_at)->setTimezone($tz));
        $markers = FastingMarker::where('user_id', $user->id)
            ->whereBetween('at', [$from, $to])
            ->pluck('at')
            ->map(fn ($at) => CarbonImmutable::parse($at)->setTimezone($tz));

        return $entries->merge($markers)->sort()->values();
    }

    /**
     * Situação agora: em jejum (desde quando, meta) ou na janela de alimentação.
     *
     * @return array<string, mixed>
     */
    public function status(User $user, FastingSetting $s, CarbonImmutable $now): array
    {
        $now = $now->setTimezone(config('app.timezone'));
        $times = $this->eatTimes($user, $now->subHours(48), $now);
        $last = $times->last();

        [$h, $m] = array_map('intval', explode(':', $s->window_start));
        $windows = collect([-1, 0, 1])->map(function (int $d) use ($now, $h, $m, $s) {
            $start = $now->startOfDay()->addDays($d)->setTime($h, $m);

            return ['start' => $start, 'end' => $start->addHours($s->windowHours())];
        });
        $current = $windows->first(fn ($w) => $now >= $w['start'] && $now < $w['end']);
        $lastEnd = $windows->filter(fn ($w) => $w['end'] <= $now)->last()['end'] ?? $now->subHours($s->fastHours());
        $nextStart = $windows->first(fn ($w) => $w['start'] > $now)['start'] ?? null;

        // Já comeu nesta janela: janela aberta até o fim
        if ($current && $last && $last >= $current['start']) {
            return [
                'state' => 'window',
                'window_end' => $current['end']->toIso8601String(),
                'last_ate' => $last->toIso8601String(),
            ];
        }

        $since = $last && $last->diffInHours($now) <= self::MAX_FAST_HOURS ? $last : $lastEnd;
        $goal = $since->addHours($s->fastHours());

        return [
            'state' => 'fasting',
            'since' => $since->toIso8601String(),
            'goal_at' => $goal->toIso8601String(),
            'elapsed_minutes' => (int) $since->diffInMinutes($now),
            'target_hours' => $s->fastHours(),
            'window_open' => (bool) $current,
            'next_window' => $current ? null : $nextStart?->toIso8601String(),
        ];
    }

    /**
     * Jejum de cada um dos últimos dias (o que terminou naquele dia).
     *
     * @return list<array{date: string, hours: float|null, met: bool}>
     */
    public function history(User $user, FastingSetting $s, CarbonImmutable $now, int $days = 14): array
    {
        $now = $now->setTimezone(config('app.timezone'));
        $times = $this->eatTimes($user, $now->startOfDay()->subDays($days + 2), $now);
        $out = [];
        for ($i = $days - 1; $i >= 0; $i--) {
            $day = $now->startOfDay()->subDays($i);
            $from = $day->setTime(self::DAY_START_HOUR, 0);
            $break = $times->first(fn ($t) => $t >= $from && $t < $from->addDay());
            $start = $break ? $times->filter(fn ($t) => $t < $break)->last() : null;
            $hours = $start && $start->diffInHours($break) <= 48 ? round($start->diffInMinutes($break) / 60, 1) : null;
            $out[] = ['date' => $day->toDateString(), 'hours' => $hours, 'met' => $hours !== null && $hours >= $s->fastHours()];
        }

        return $out;
    }
}
