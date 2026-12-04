<?php

namespace App\Services;

use App\Models\DiaryEntry;
use App\Models\User;
use App\Models\WeightGoal;
use Carbon\CarbonImmutable;

/**
 * Gasto real: quanto a pessoa gasta de verdade, comparando o que comeu com o quanto o peso mudou.
 * gasto real = média comida − (kg por dia × 7.700). Só sugere; nada muda sem a pessoa aceitar.
 */
class RealExpenditure
{
    /** Janela (dias) de refeições e pesagens */
    public const WINDOW = 21;

    public const NEED_DAYS = 10;

    public const NEED_WEIGH_INS = 6;

    private const NEED_SPAN = 14;

    /** Dia com menos que isto do gasto em repouso = registro incompleto, não entra na média */
    private const COMPLETE = 0.6;

    /** Pesagens oscilando mais que isto (kcal/dia de incerteza) ainda não dão um número confiável */
    private const MAX_ERROR = 250;

    /** Fora desta faixa da fórmula, o mais provável é faltar registro, não um gasto diferente */
    private const PLAUSIBLE = [0.75, 1.35];

    private const OBJECTIVE_DELTA = ['lose' => -400, 'keep' => 0, 'gain' => 300];

    public function __construct(private WeightGoalCoach $coach, private EnergyEstimator $energy, private TrendSummary $trend) {}

    /**
     * `state`: profile (falta dado do corpo) · collecting (faltam registros) · unstable (pesagens oscilando) ·
     * implausible (provável falta de registro) · ready.
     *
     * @return array<string, mixed>
     */
    public function for(User $user, ?CarbonImmutable $today = null): array
    {
        $today ??= CarbonImmutable::today();
        $e = $this->energy->forDate($user, $today->toDateString());
        if (! $e['available']) {
            return ['state' => 'profile'];
        }

        $eaten = DiaryEntry::where('user_id', $user->id)
            ->whereBetween('date', [$today->subDays(self::WINDOW)->toDateString(), $today->subDay()->toDateString()])
            ->selectRaw('date, SUM(kcal) kcal')->groupBy('date')->pluck('kcal')
            ->filter(fn ($k) => (float) $k >= $e['tmb'] * self::COMPLETE);
        $fit = $this->coach->pace($user, $today);
        $base = [
            'days' => $eaten->count(), 'need_days' => self::NEED_DAYS,
            'weigh_ins' => $fit['n'] ?? $this->coach->trend($user)->whereBetween('date', [$today->subDays(self::WINDOW)->toDateString(), $today->toDateString()])->count(),
            'need_weigh_ins' => self::NEED_WEIGH_INS,
            'current' => $e['get'],
            'calibrated' => $e['calibrated'],
        ];
        if ($eaten->count() < self::NEED_DAYS || ! $fit || $fit['n'] < self::NEED_WEIGH_INS || $fit['span'] < self::NEED_SPAN) {
            return ['state' => 'collecting', ...$base];
        }

        $perKgWeek = WeightGoalCoach::KCAL_PER_KG / 7;
        if ($fit['error'] * $perKgWeek > self::MAX_ERROR) {
            return ['state' => 'unstable', ...$base];
        }

        $avg = (float) $eaten->avg();
        $real = (int) (round(($avg - $fit['rate'] * $perKgWeek) / 10) * 10);
        $ratio = $real / $e['formula_get'];
        $numbers = [
            ...$base,
            'avg_kcal' => (int) round($avg),
            'rate_kg_week' => round($fit['rate'], 2),
            // O que a conta previa para a balança, pelo gasto usado hoje
            'expected_kg_week' => round(($avg - $e['get']) / $perKgWeek, 2),
        ];
        if ($ratio < self::PLAUSIBLE[0] || $ratio > self::PLAUSIBLE[1]) {
            return ['state' => 'implausible', ...$numbers];
        }

        return [
            'state' => 'ready',
            ...$numbers,
            'real' => $real,
            'factor' => round($ratio, 3),
            'differs' => abs($real - $e['get']) >= 100,
            'goal_kcal' => $user->goalFor($today->toDateString())?->kcal,
            'suggested_kcal' => $this->suggestedGoal($user, $real, $e, $today),
        ];
    }

    /**
     * Meta de calorias pelo gasto real. Com meta de peso ativa, vale a sugestão dela (um número só no app).
     *
     * @param  array<string, mixed>  $e
     */
    private function suggestedGoal(User $user, int $real, array $e, CarbonImmutable $today): ?int
    {
        $goal = $user->goalFor($today->toDateString());
        if (! $goal) {
            return null;
        }
        $weightGoal = WeightGoal::where('user_id', $user->id)->latest('id')->first();
        if ($weightGoal && ! $weightGoal->achieved_at) {
            return $this->coach->status($user, $weightGoal, $today)['suggested_kcal'] ?? null;
        }
        $objective = $this->trend->objective($user, $weightGoal);
        if (! $objective) {
            return null;
        }
        // Nunca abaixo do gasto em repouso nem do mínimo seguro (a mesma regra das metas sugeridas)
        $floor = max($e['tmb'], $e['sex'] === 'f' ? 1200 : 1500);
        $kcal = max((int) (round(($real + self::OBJECTIVE_DELTA[$objective]) / 50) * 50), (int) (ceil($floor / 50) * 50));

        return abs($kcal - $goal->kcal) >= 100 ? $kcal : null;
    }
}
