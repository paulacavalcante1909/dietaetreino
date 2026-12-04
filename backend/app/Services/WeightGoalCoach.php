<?php

namespace App\Services;

use App\Models\DiaryEntry;
use App\Models\User;
use App\Models\Weight;
use App\Models\WeightGoal;
use App\Models\WorkoutSession;
use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;

/**
 * Meta de peso com data: viabilidade (ao definir) e "devo continuar assim?" (acompanhamento).
 * Usa a tendência do peso (média móvel que tira o sobe-e-desce do dia a dia) e 1 kg ≈ 7.700 kcal.
 */
class WeightGoalCoach
{
    public const KCAL_PER_KG = 7700;

    /** Suavização da tendência por dia (~10%, como os apps de "peso com tendência") */
    private const ALPHA = 0.1;

    /** Ritmo semanal em % do peso: [ok, puxado] — acima disso não é recomendado */
    private const SAFE = ['lose' => [0.75, 1.0], 'gain' => [0.5, 0.75]];

    /**
     * Pesos com a tendência de cada dia.
     *
     * @return Collection<int, array{date: string, kg: float, trend: float}>
     */
    public function trend(User $user): Collection
    {
        $trend = null;
        $last = null;

        return Weight::where('user_id', $user->id)->orderBy('date')->get(['date', 'kg'])->map(function (Weight $w) use (&$trend, &$last) {
            $date = CarbonImmutable::parse($w->date);
            $kg = (float) $w->kg;
            if ($trend === null) {
                $trend = $kg;
            } else {
                // Com dias sem pesagem, a tendência anda proporcionalmente mais
                $gap = max(1, (int) $last->diffInDays($date));
                $trend += (1 - (1 - self::ALPHA) ** $gap) * ($kg - $trend);
            }
            $last = $date;

            return ['date' => $date->toDateString(), 'kg' => $kg, 'trend' => round($trend, 2)];
        });
    }

    /**
     * Peso atual: valor de hoje na reta ajustada às pesagens das últimas 3 semanas (tira o sobe-e-desce
     * sem o atraso da média móvel). Com poucas pesagens, o último peso registrado.
     */
    public function current(User $user, ?CarbonImmutable $today = null): ?float
    {
        $fit = $this->fit($this->trend($user), $today ?? CarbonImmutable::today());

        return $fit ? round($fit['current'], 2) : ($this->trend($user)->last()['kg'] ?? null);
    }

    /**
     * Ritmo real (kg/semana) e peso de hoje pela reta das pesagens das últimas 3 semanas.
     *
     * @return array{rate: float, current: float, n: int, span: float, error: float}|null
     */
    public function pace(User $user, ?CarbonImmutable $today = null): ?array
    {
        $today ??= CarbonImmutable::today();

        return $this->fit($this->trend($user)->where('date', '<=', $today->toDateString()), $today);
    }

    /**
     * Reta (regressão linear) nas pesagens das últimas 3 semanas: ritmo (kg/semana) e valor de hoje.
     * Nulo com menos de 2 pesagens ou espalhadas por menos de 1 semana.
     *
     * `n`/`span`: pesagens e dias cobertos; `error`: incerteza do ritmo (erro padrão, kg/semana).
     *
     * @return array{rate: float, current: float, n: int, span: float, error: float}|null
     */
    private function fit(Collection $series, CarbonImmutable $today): ?array
    {
        $recent = $series->where('date', '>=', $today->subDays(21)->toDateString())->values();
        $xs = $recent->map(fn ($p) => (float) $today->diffInDays(CarbonImmutable::parse($p['date']), false))->all();
        if (count($xs) < 2 || max($xs) - min($xs) < 7) {
            return null;
        }
        $ys = $recent->pluck('kg')->all();
        $n = count($xs);
        $mx = array_sum($xs) / $n;
        $my = array_sum($ys) / $n;
        $sxy = $sxx = 0.0;
        foreach ($xs as $i => $x) {
            $sxy += ($x - $mx) * ($ys[$i] - $my);
            $sxx += ($x - $mx) ** 2;
        }
        $slope = $sxx > 0 ? $sxy / $sxx : 0;

        $sse = 0.0;
        foreach ($xs as $i => $x) {
            $sse += ($ys[$i] - $my - $slope * ($x - $mx)) ** 2;
        }
        $error = $n > 2 && $sxx > 0 ? sqrt($sse / ($n - 2) / $sxx) * 7 : 0.0;

        return ['rate' => $slope * 7, 'current' => $my - $slope * $mx, 'n' => $n, 'span' => max($xs) - min($xs), 'error' => $error];
    }

    /**
     * Viabilidade de uma meta: quanto falta, ritmo, calorias por dia e nível (ok / puxado / não recomendado).
     *
     * @return array<string, mixed>
     */
    public function plan(User $user, float $current, float $target, CarbonImmutable $date, ?CarbonImmutable $today = null): array
    {
        $today ??= CarbonImmutable::today();
        $days = max(1, (int) $today->diffInDays($date, false));
        $weeks = $days / 7;
        $rate = ($target - $current) / $weeks; // kg/semana (negativo = perder)
        $dir = $target < $current ? 'lose' : 'gain';
        $pct = abs($rate) / $current * 100;
        [$ok, $hard] = self::SAFE[$dir];
        $level = $pct <= $ok ? 'ok' : ($pct <= $hard ? 'hard' : 'no');

        // Data realista: no limite do ritmo "ok"
        $suggested = null;
        if ($level === 'no') {
            $safeWeeks = abs($target - $current) / ($current * $ok / 100);
            $suggested = $today->addDays((int) ceil($safeWeeks * 7))->toDateString();
        }

        $minHealthy = $user->height_cm ? round(18.5 * ($user->height_cm / 100) ** 2, 1) : null;

        return [
            'direction' => $dir,
            'current_kg' => round($current, 1),
            'delta_kg' => round($target - $current, 1),
            'weeks' => round($weeks, 1),
            'rate_kg_week' => round($rate, 2),
            'pct_week' => round($pct, 2),
            'kcal_day' => (int) (round($rate * self::KCAL_PER_KG / 7 / 10) * 10),
            'level' => $level,
            'suggested_date' => $suggested,
            'min_healthy_kg' => $minHealthy,
            'below_healthy' => $minHealthy !== null && $target < $minHealthy,
        ];
    }

    /**
     * "Devo continuar assim?": progresso, previsão para a data e veredito com sugestões.
     *
     * @return array<string, mixed>
     */
    public function status(User $user, WeightGoal $goal, ?CarbonImmutable $today = null): array
    {
        $today ??= CarbonImmutable::today();
        $series = $this->trend($user);
        $dir = $goal->direction();
        $current = $this->current($user, $today) ?? $goal->start_kg;
        $total = $goal->target_kg - $goal->start_kg;
        $done = $current - $goal->start_kg;
        $daysLeft = (int) $today->diffInDays($goal->target_date, false);

        $base = [
            'current_kg' => round($current, 1),
            'done_kg' => round($done, 1),
            'total_kg' => round($total, 1),
            'progress' => $total != 0 ? max(0, min(1, $done / $total)) : 1,
            'days_left' => max(0, $daysLeft),
            'weeks_left' => round(max(0, $daysLeft) / 7, 1),
            'logged_days' => DiaryEntry::where('user_id', $user->id)->whereBetween('date', [$today->subDays(6)->toDateString(), $today->toDateString()])->distinct()->count('date'),
            'weigh_ins' => $series->where('date', '>=', $today->subDays(13)->toDateString())->count(),
        ];

        if ($dir * ($current - $goal->target_kg) >= 0) {
            if (! $goal->achieved_at) {
                $goal->forceFill(['achieved_at' => now()])->save();
            }

            return [...$base, 'verdict' => 'reached'];
        }

        // Ritmo real: reta ajustada às pesagens das últimas ~3 semanas (sem o atraso da média móvel)
        $fit = $this->fit($series, $today);
        if (! $fit) {
            return [...$base, 'verdict' => 'few_data'];
        }
        $observed = $fit['rate']; // kg/semana
        $current = $fit['current'];
        $base['current_kg'] = round($current, 1);
        $base['done_kg'] = round($current - $goal->start_kg, 1);
        $base['progress'] = $total != 0 ? max(0, min(1, ($current - $goal->start_kg) / $total)) : 1;

        if ($daysLeft <= 0) {
            // Prazo passou: sugere a data em que chega no ritmo atual
            return [...$base, 'verdict' => 'overdue', 'rate_kg_week' => round($observed, 2), 'suggested_date' => $this->dateAtRate($current, $goal->target_kg, $observed, $today)];
        }

        $weeksLeft = $daysLeft / 7;
        $forecast = $current + $observed * $weeksLeft;
        $required = ($goal->target_kg - $current) / $weeksLeft;
        $pct = abs($observed) / $current * 100;
        [, $hard] = self::SAFE[$dir < 0 ? 'lose' : 'gain'];

        $verdict = $dir * $observed > 0 && $pct > $hard ? 'too_fast'
            : ($dir * ($forecast - $goal->target_kg) >= -0.5 ? 'on_track' : 'slow');

        // O que falta por dia (negativo = comer menos) e em treinos por semana
        $kcalDay = (int) (round(($required - $observed) * self::KCAL_PER_KG / 7 / 50) * 50);
        if ($verdict === 'too_fast') {
            $kcalDay = (int) (round((($dir * $current * $hard / 100) - $observed) * self::KCAL_PER_KG / 7 / 50) * 50);
        }
        $avgWorkout = (float) WorkoutSession::where('user_id', $user->id)->where('date', '>=', $today->subDays(30)->toDateString())->avg('kcal_burned');
        $workouts = $dir < 0 && $verdict === 'slow' && $avgWorkout > 50 ? (int) ceil(abs($kcalDay) * 7 / $avgWorkout) : null;

        $goalKcal = $user->goalFor($today->toDateString())?->kcal;
        $suggestedKcal = $goalKcal && $verdict !== 'on_track' ? max(1200, (int) (round(($goalKcal + $kcalDay) / 50) * 50)) : null;

        return [
            ...$base,
            'verdict' => $verdict,
            'rate_kg_week' => round($observed, 2),
            'forecast_kg' => round($forecast, 1),
            'kcal_day' => $verdict === 'on_track' ? 0 : $kcalDay,
            'extra_workouts' => $workouts,
            'goal_kcal' => $goalKcal,
            'suggested_kcal' => $suggestedKcal !== $goalKcal ? $suggestedKcal : null,
        ];
    }

    /** Data em que chega no ritmo atual (se estiver indo na direção certa) */
    private function dateAtRate(float $current, float $target, float $rate, CarbonImmutable $today): ?string
    {
        if ($rate == 0 || ($target - $current) / $rate < 0) {
            return null;
        }

        return $today->addDays((int) ceil(($target - $current) / $rate * 7))->toDateString();
    }
}
