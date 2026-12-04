<?php

namespace App\Services;

use App\Models\DiaryEntry;
use App\Models\FastingSetting;
use App\Models\User;
use App\Models\WaterLog;
use App\Models\Weight;
use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Resumo da semana (aba Resumo e notificação de domingo): peso, balanço e constância,
 * mais até 3 dicas com uma ação. Só entra o que os módulos ligados permitem.
 */
class WeekReview
{
    public const MAX_INSIGHTS = 3;

    /** Dica dispensada descansa este tempo (dias) */
    public const REST_DAYS = 28;

    public const INSIGHTS = ['sodium', 'weekend', 'protein', 'few_weights', 'few_meals', 'workouts', 'water', 'fasting'];

    public function __construct(
        private WeightGoalCoach $coach,
        private EnergyEstimator $energy,
        private TrendSummary $trend,
        private TrainingLog $log,
        private FastingTracker $fasting,
    ) {}

    /** Domingo da semana de uma data */
    public static function weekStart(CarbonImmutable $day): CarbonImmutable
    {
        return $day->startOfWeek(CarbonImmutable::SUNDAY);
    }

    /**
     * @return array<string, mixed>
     */
    public function for(User $user, CarbonImmutable $start, ?CarbonImmutable $today = null): array
    {
        $today ??= CarbonImmutable::today();
        $start = self::weekStart($start);
        $end = $start->addDays(6);
        $ref = $end->min($today);
        $range = [$start->toDateString(), $ref->toDateString()];

        $weight = null;
        if ($user->hasModule('weight')) {
            $pace = $this->coach->pace($user, $ref);
            $weight = [
                'rate_kg_week' => $pace ? round($pace['rate'], 2) : null,
                'weigh_ins' => Weight::where('user_id', $user->id)->whereBetween('date', $range)->count(),
            ];
        }

        $food = null;
        if ($user->hasModule('food')) {
            $days = $this->days($user, $range[0], $range[1]);
            $food = [
                'logged_days' => $days->count(),
                'elapsed_days' => (int) $start->diffInDays($ref) + 1,
                'balance' => $this->balance($user, $days->where('date', '<', $today->toDateString())),
            ];
        }

        $workouts = $user->hasModule('workouts')
            ? ['days' => $this->log->dates($user->id, $range[0], $range[1])->count(), 'goal' => (int) ($user->weekly_workout_goal ?? 3)]
            : null;

        return [
            'start' => $start->toDateString(),
            'current' => $start->equalTo(self::weekStart($today)),
            'objective' => $this->trend->objective($user),
            'weight' => $weight,
            'food' => $food,
            'workouts' => $workouts,
        ];
    }

    /**
     * Frase do resumo para a notificação; nula sem nada para contar.
     *
     * @param  array<string, mixed>  $r
     */
    public function line(array $r): ?string
    {
        $parts = [];
        $rate = $r['weight']['rate_kg_week'] ?? null;
        if ($rate !== null) {
            $parts[] = abs($rate) < 0.1 ? 'peso estável' : ($rate < 0 ? '−' : '+').$this->num(abs($rate), 1).' kg por semana';
        }
        if ($b = $r['food']['balance'] ?? null) {
            $perDay = $b['kcal'] / $b['days'];
            $parts[] = '~'.$this->num(round(abs($perDay), -1)).' kcal/dia '.($perDay >= 0 ? 'abaixo' : 'acima').' do gasto';
        } elseif ($n = $r['food']['logged_days'] ?? 0) {
            $parts[] = "refeições em {$n} de 7 dias";
        }
        if ($r['workouts']['days'] ?? 0) {
            $parts[] = "{$r['workouts']['days']} de {$r['workouts']['goal']} treinos";
        }

        return $parts ? ucfirst(implode(' · ', $parts)) : null;
    }

    /**
     * Até 3 dicas, as mais importantes primeiro. Dispensada na semana ocupa a vaga (não vira outra na hora)
     * e o tipo só volta depois de 4 semanas.
     *
     * @return list<array{type: string, emoji: string, title: string, text: string, action: array{label: string, to: string}|null}>
     */
    public function insights(User $user, ?CarbonImmutable $today = null): array
    {
        $today ??= CarbonImmutable::today();
        $off = DB::table('insight_dismissals')->where('user_id', $user->id)->pluck('dismissed_on', 'type');
        $slots = self::MAX_INSIGHTS - $off->filter(fn ($d) => substr((string) $d, 0, 10) >= self::weekStart($today)->toDateString())->count();
        $since = $today->subDays(self::REST_DAYS)->toDateString();

        $month = $user->hasModule('food') ? $this->days($user, $today->subDays(28)->toDateString(), $today->subDay()->toDateString()) : collect();
        $out = [];
        foreach (self::INSIGHTS as $type) {
            if ($slots <= count($out)) {
                break;
            }
            if (isset($off[$type]) && substr((string) $off[$type], 0, 10) > $since) {
                continue;
            }
            $found = match ($type) {
                'sodium' => $this->sodium($user, $month, $today),
                'weekend' => $this->weekend($user, $month, $today),
                'protein' => $this->protein($user, $month, $today),
                'few_weights' => $this->fewWeights($user, $today),
                'few_meals' => $this->fewMeals($user, $month, $today),
                'workouts' => $this->workouts($user, $today),
                'water' => $this->water($user, $today),
                'fasting' => $this->fasting($user, $month, $today),
            };
            if ($found) {
                $out[] = ['type' => $type, ...$found];
            }
        }

        return $out;
    }

    /** Peso subiu logo depois de um dia salgado: é água, não gordura */
    private function sodium(User $user, Collection $month, CarbonImmutable $today): ?array
    {
        if (! $user->hasModule('weight') || ! $user->hasModule('food')) {
            return null;
        }
        [$last, $prev] = Weight::where('user_id', $user->id)->whereDate('date', '<=', $today->toDateString())->orderByDesc('date')->limit(2)->get()->pad(2, null)->all();
        if (! $last || ! $prev) {
            return null;
        }
        $on = CarbonImmutable::parse($last->date);
        $up = (float) $last->kg - (float) $prev->kg;
        $limit = max(2600, 1.3 * (float) ($user->goalFor($on->toDateString())?->sodium_mg ?? 2000));
        $salty = $month->firstWhere('date', $on->subDay()->toDateString());
        if ($up < 0.5 || $on->diffInDays($today) > 3 || CarbonImmutable::parse($prev->date)->diffInDays($on) > 4 || ! $salty || $salty['sodium'] < $limit) {
            return null;
        }

        return $this->make('💧', 'O peso subiu? Deve ser água', 'A balança marcou +'.$this->num($up, 1).' kg depois de um dia com bastante sal ('.$this->num($salty['sodium']).' mg de sódio). O corpo segura líquido e costuma voltar em 2 ou 3 dias.');
    }

    /** Fim de semana bem acima dos dias úteis */
    private function weekend(User $user, Collection $month, CarbonImmutable $today): ?array
    {
        [$end, $week] = $month->partition(fn ($d) => CarbonImmutable::parse($d['date'])->isWeekend());
        if ($end->count() < 3 || $week->count() < 6 || $this->trend->objective($user) === 'gain') {
            return null;
        }
        $extra = $end->avg('kcal') - $week->avg('kcal');
        if ($extra < 300) {
            return null;
        }
        $text = 'Nas últimas 4 semanas, sábado e domingo tiveram ~'.$this->num(round($extra, -1)).' kcal a mais por dia que os dias úteis.';
        $e = $this->energy->forDate($user, $today->toDateString());
        $deficit = $e['available'] ? $e['get'] - $week->avg('kcal') : 0;
        $lost = $deficit > 100 ? (int) min(5, round(2 * $extra / $deficit)) : 0;
        if ($lost >= 1) {
            $text .= " Isso desfaz o esforço de {$lost} ".($lost === 1 ? 'dia útil.' : 'dias úteis.');
        }

        return $this->make('📅', 'O fim de semana pesa mais', $text, 'Ver os dias', '/progresso?aba=semana');
    }

    /** Proteína abaixo da meta na maior parte dos últimos 7 dias */
    private function protein(User $user, Collection $month, CarbonImmutable $today): ?array
    {
        $goal = (float) ($user->goalFor($today->toDateString())?->protein_g ?? 0);
        $days = $month->where('date', '>=', $today->subDays(7)->toDateString());
        $low = $days->filter(fn ($d) => $d['protein'] < $goal * 0.8);
        if ($goal <= 0 || $low->count() < 3 || $low->count() * 2 < $days->count()) {
            return null;
        }
        $trains = $user->hasModule('workouts') && $this->log->dates($user->id, $today->subDays(7)->toDateString(), $today->toDateString())->isNotEmpty();
        $why = $this->trend->objective($user) === 'lose' ? 'Ela dá saciedade e ajuda a perder gordura sem perder músculo.' : ($trains ? 'Ela ajuda seu corpo a se recuperar dos treinos.' : 'Ela dá saciedade e mantém os músculos.');

        return $this->make('🥚', 'Proteína abaixo da meta', "Em {$low->count()} dos últimos {$days->count()} dias registrados, ficou longe dos ".$this->num($goal)." g. {$why}", 'De onde vem a sua', '/progresso?aba=alimentos&nutriente=protein');
    }

    private function fewWeights(User $user, CarbonImmutable $today): ?array
    {
        if (! $user->hasModule('weight') || Weight::where('user_id', $user->id)->whereBetween('date', [$today->subDays(13)->toDateString(), $today->toDateString()])->count() >= 2) {
            return null;
        }

        return $this->make('⚖️', 'Pese-se 2 vezes por semana', 'Com mais pesagens dá para separar o sobe e desce do dia a dia do que mudou de verdade.', 'Registrar peso', '/progresso?aba=peso&registrar=1');
    }

    private function fewMeals(User $user, Collection $month, CarbonImmutable $today): ?array
    {
        $n = $month->where('date', '>=', $today->subDays(7)->toDateString())->count();
        if (! $user->hasModule('food') || $n >= 4 || $user->created_at > $today->subDays(7)) {
            return null;
        }

        return $this->make('📝', 'Registre mais dias', $n === 0 ? 'Não há refeições registradas nos últimos 7 dias. Com 5 dias por semana, as contas ficam confiáveis.' : "Só {$n} dos últimos 7 dias ".($n === 1 ? 'tem' : 'têm').' refeições. Com 5 dias por semana, as contas ficam confiáveis.', 'Registrar refeição', '/adicionar');
    }

    /** De quinta em diante, se a meta da semana ainda dá e falta treino */
    private function workouts(User $user, CarbonImmutable $today): ?array
    {
        $start = self::weekStart($today);
        $dates = $this->log->dates($user->id, $start->toDateString(), $today->toDateString());
        $left = (int) ($user->weekly_workout_goal ?? 3) - $dates->count();
        $daysLeft = 6 - (int) $start->diffInDays($today) + ($dates->contains($today->toDateString()) ? 0 : 1);
        if (! $user->hasModule('workouts') || $today->dayOfWeek < CarbonImmutable::THURSDAY || $left < 1 || $left > $daysLeft) {
            return null;
        }

        return $this->make('🎯', $left === 1 ? 'Falta 1 treino para a meta' : "Faltam {$left} treinos para a meta", 'A semana fecha no sábado. Um treino curto também conta.', 'Treinar', '/treinos?treinar=1');
    }

    /** Pouca água nos dias de treino */
    private function water(User $user, CarbonImmutable $today): ?array
    {
        $goal = (int) ($user->goalFor($today->toDateString())?->water_ml ?? 0);
        if (! $user->hasModule('food') || ! $user->hasModule('workouts') || $goal <= 0) {
            return null;
        }
        $from = $today->subDays(14)->toDateString();
        $to = $today->subDay()->toDateString();
        $drank = WaterLog::where('user_id', $user->id)->whereBetween('date', [$from, $to])->selectRaw('date, SUM(ml) ml')->groupBy('date')->pluck('ml', 'date')
            ->mapWithKeys(fn ($ml, $d) => [substr((string) $d, 0, 10) => (int) $ml]);
        // Só dias em que a água foi registrada: sem registro não dá para saber
        $days = $this->log->dates($user->id, $from, $to)->filter(fn ($d) => isset($drank[$d]));
        $low = $days->filter(fn ($d) => $drank[$d] < $goal * 0.7);
        if ($low->count() < 2 || $low->count() * 2 < $days->count()) {
            return null;
        }

        return $this->make('🚰', 'Beba mais nos dias de treino', "Em {$low->count()} dos últimos {$days->count()} dias de treino, a água ficou bem abaixo da meta.", 'Ligar lembretes', '/lembretes');
    }

    /** Come menos nos dias em que cumpre o jejum */
    private function fasting(User $user, Collection $month, CarbonImmutable $today): ?array
    {
        $s = $user->hasModule('fasting') ? FastingSetting::where('user_id', $user->id)->where('enabled', true)->first() : null;
        if (! $s || $this->trend->objective($user) === 'gain') {
            return null;
        }
        $kcal = $month->pluck('kcal', 'date');
        [$met, $not] = collect($this->fasting->history($user, $s, CarbonImmutable::now(), 28))
            ->filter(fn ($d) => $d['hours'] !== null && isset($kcal[$d['date']]))->partition('met');
        if ($met->count() < 4 || $not->count() < 4) {
            return null;
        }
        $less = $not->avg(fn ($d) => $kcal[$d['date']]) - $met->avg(fn ($d) => $kcal[$d['date']]);

        return $less < 150 ? null : $this->make('⏱️', 'O jejum está ajudando', 'Nos dias em que você cumpriu o jejum, comeu ~'.$this->num(round($less, -1)).' kcal a menos.', 'Ver meu jejum', '/jejum');
    }

    /**
     * Totais por dia com refeição registrada.
     *
     * @return Collection<int, array{date: string, kcal: float, protein: float, sodium: float}>
     */
    private function days(User $user, string $from, string $to): Collection
    {
        return DiaryEntry::where('user_id', $user->id)->whereBetween('date', [$from, $to])
            ->selectRaw('date, SUM(kcal) kcal, SUM(protein) protein, SUM(sodium) sodium')->groupBy('date')->orderBy('date')->get()
            ->map(fn ($r) => ['date' => substr((string) $r->date, 0, 10), 'kcal' => (float) $r->kcal, 'protein' => (float) $r->protein, 'sodium' => (float) $r->sodium])
            ->toBase();
    }

    /**
     * Gasto − comido nos dias dados (positivo = comeu menos). Nulo sem dias ou sem os dados do corpo.
     *
     * @return array{kcal: int, days: int}|null
     */
    private function balance(User $user, Collection $days): ?array
    {
        $total = 0.0;
        foreach ($days as $d) {
            $e = $this->energy->forDate($user, $d['date']);
            if (! $e['available']) {
                return null;
            }
            $total += $e['get'] - $d['kcal'];
        }

        return $days->isEmpty() ? null : ['kcal' => (int) round($total), 'days' => $days->count()];
    }

    private function num(float $n, int $decimals = 0): string
    {
        return number_format($n, $decimals, ',', '.');
    }

    /** @return array{emoji: string, title: string, text: string, action: array{label: string, to: string}|null} */
    private function make(string $emoji, string $title, string $text, ?string $label = null, ?string $to = null): array
    {
        return ['emoji' => $emoji, 'title' => $title, 'text' => $text, 'action' => $label ? ['label' => $label, 'to' => $to] : null];
    }
}
