<?php

namespace App\Services;

use App\Models\DiaryEntry;
use App\Models\User;
use App\Models\WeightGoal;
use Carbon\CarbonImmutable;

/**
 * "Seu rumo": responde "estou perdendo ou ganhando peso?" juntando o que o app já sabe.
 * A balança manda (ritmo pela reta das pesagens); a conta confirma (comido − gasto dos últimos 7 dias).
 */
class TrendSummary
{
    public const OBJECTIVES = ['lose', 'keep', 'gain'];

    /** Respondeu "só quero me organizar" (nulo no cadastro = ainda não respondeu) */
    public const NONE = 'none';

    public function __construct(private WeightGoalCoach $coach, private EnergyEstimator $energy) {}

    /**
     * Objetivo valendo: o escolhido pela pessoa; sem ele, a direção da meta de peso ativa.
     */
    public function objective(User $user, ?WeightGoal $goal = null): ?string
    {
        if (in_array($user->objective, self::OBJECTIVES, true)) {
            return $user->objective;
        }
        if ($user->objective === self::NONE) {
            return null;
        }
        $goal ??= WeightGoal::where('user_id', $user->id)->latest('id')->first();
        if ($goal && ! $goal->achieved_at) {
            return $goal->direction() < 0 ? 'lose' : 'gain';
        }

        return null;
    }

    /**
     * @return array<string, mixed>
     */
    public function for(User $user, ?CarbonImmutable $today = null): array
    {
        $today ??= CarbonImmutable::today();
        $goal = WeightGoal::where('user_id', $user->id)->latest('id')->first();
        $series = $this->coach->trend($user);
        $pace = $this->coach->pace($user, $today);

        return [
            'objective' => $this->objective($user, $goal),
            'objective_answered' => $user->objective !== null,
            'weight' => [
                'current_kg' => $this->coach->current($user, $today),
                'rate_kg_week' => $pace ? round($pace['rate'], 2) : null,
                'weigh_ins_14d' => $series->where('date', '>=', $today->subDays(13)->toDateString())->count(),
                'last_date' => $series->last()['date'] ?? null,
                'points' => $series->where('date', '>=', $today->subDays(21)->toDateString())->map(fn ($p) => ['date' => $p['date'], 'kg' => $p['kg']])->values(),
            ],
            'goal' => $goal,
            'status' => $goal ? $this->coach->status($user, $goal, $today) : null,
            'balance' => $this->balance($user, $today),
        ];
    }

    /**
     * Comido − gasto estimado nos últimos 7 dias já encerrados que têm refeições registradas.
     * Positivo = comeu menos do que gastou. Nulo sem perfil completo ou sem registros.
     *
     * @return array{kcal: int, days: int, rate_kg_week: float}|null
     */
    private function balance(User $user, CarbonImmutable $today): ?array
    {
        if (! $user->hasModule('food')) {
            return null;
        }
        $from = $today->subDays(7)->toDateString();
        $to = $today->subDay()->toDateString();
        $eaten = DiaryEntry::where('user_id', $user->id)->whereBetween('date', [$from, $to])
            ->selectRaw('date, SUM(kcal) kcal')->groupBy('date')->pluck('kcal', 'date');

        $total = 0.0;
        $days = 0;
        foreach ($eaten as $date => $kcal) {
            $e = $this->energy->forDate($user, substr((string) $date, 0, 10));
            if (! $e['available']) {
                return null;
            }
            $total += $e['get'] - (float) $kcal;
            $days++;
        }
        if ($days === 0) {
            return null;
        }

        return [
            'kcal' => (int) round($total),
            'days' => $days,
            // Média por dia × 7 ÷ 7.700 kcal por kg (negativo = perder)
            'rate_kg_week' => round(-($total / $days) * 7 / WeightGoalCoach::KCAL_PER_KG, 2),
        ];
    }
}
