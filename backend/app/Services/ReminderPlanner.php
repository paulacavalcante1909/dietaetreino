<?php

namespace App\Services;

use App\Models\DiaryEntry;
use App\Models\FastingSetting;
use App\Models\NotificationSetting;
use App\Models\User;
use App\Models\WaterLog;
use App\Models\Weight;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\URL;

/**
 * Decide quais lembretes vencem agora para uma pessoa.
 * Cada lembrete só sai se ainda fizer sentido (ex.: almoço já registrado = sem aviso).
 * Um lembrete vence numa janela de 5 min a partir do horário (o agendador roda a cada minuto);
 * a chave única evita repetir. Módulo desligado = sem os lembretes dele (as preferências ficam guardadas).
 */
class ReminderPlanner
{
    /** Janela (min) em que um lembrete ainda pode sair depois do horário */
    private const WINDOW = 5;

    /** Ordem de importância quando o limite do dia aperta */
    private const PRIORITY = ['fast_done' => 1, 'window_closing' => 2, 'workout' => 1, 'streak' => 1, 'week_risk' => 1, 'meal' => 2, 'missed_meal' => 3, 'weigh_in' => 4, 'weekly_summary' => 4, 'water' => 5, 'night_summary' => 6];

    public function __construct(private TrainingLog $log, private FastingTracker $fasting, private WeekReview $review) {}

    /**
     * @return list<array{type: string, key: string, title: string, body: string, url: string, actions?: list<array{action: string, title: string, url: string}>}>
     */
    public function due(User $user, NotificationSetting $s, CarbonImmutable $now): array
    {
        $local = $now->setTimezone($s->timezone ?: config('app.timezone'));
        $today = $local->toDateString();
        $minute = $local->hour * 60 + $local->minute;

        if ($this->quiet($minute, $s)) {
            return [];
        }

        $at = fn (int $target): bool => $target >= 0 && $minute >= $target && $minute < $target + self::WINDOW;
        $out = [];
        $food = $user->hasModule('food');
        $workouts = $user->hasModule('workouts');

        // Refeições: antes do horário (se ainda não registrada) e 1 h depois (se esquecida)
        if ($food && ($s->meals || $s->missed_meal)) {
            $logged = DiaryEntry::where('user_id', $user->id)->whereDate('date', $today)->pluck('meal_id')->unique()->flip();
            foreach ($user->meals()->where('active', true)->whereNotNull('time')->get() as $meal) {
                if (isset($logged[$meal->id])) {
                    continue;
                }
                $time = $this->minutes($meal->time);
                if ($s->meals && $at($time - $s->meals_lead)) {
                    $out[] = $this->make('meal', "meal:{$meal->id}:{$today}", "{$meal->name} em {$s->meals_lead} min 🍽️", 'Toque para registrar o que vai comer.', "/adicionar?refeicao={$meal->id}");
                }
                if ($s->missed_meal && $at($time + 60)) {
                    $out[] = $this->make('missed_meal', "missed:{$meal->id}:{$today}", "Registrou o {$this->lower($meal->name)}?", 'Ainda dá tempo: leva só alguns toques.', "/adicionar?refeicao={$meal->id}");
                }
            }
        }

        // Água: só se estiver atrás do esperado para o horário (07h → 21h)
        if ($food && $s->water) {
            foreach ($s->water_times ?? [] as $time) {
                $target = $this->minutes($time);
                if (! $at($target)) {
                    continue;
                }
                $goal = (int) ($user->goalFor($today)?->water_ml ?? 0);
                $drank = (int) WaterLog::where('user_id', $user->id)->whereDate('date', $today)->sum('ml');
                $expected = $goal * max(0, min(1, ($target - 7 * 60) / (14 * 60)));
                if ($goal > 0 && $drank < $goal && $drank < $expected * 0.75) {
                    $left = number_format(($goal - $drank) / 1000, 1, ',', '');
                    $out[] = $this->make('water', "water:{$time}:{$today}", "Faltam {$left} L para sua meta de água 💧", 'Um copo agora já ajuda.', '/', [
                        $this->waterAction($user, $today, 250),
                        $this->waterAction($user, $today, 500),
                    ]);
                }
            }
        }

        $trainedToday = null;
        $trained = function () use (&$trainedToday, $user, $today): bool {
            return $trainedToday ??= $this->log->dates($user->id, $today, $today)->isNotEmpty();
        };

        // Treino: um horário fixo, todos os dias, se ainda não treinou
        if ($workouts && $s->workout && $s->workout_time && $at($this->minutes($s->workout_time) - $s->workout_lead) && ! $trained()) {
            $out[] = $this->make('workout', "workout:{$today}", "Treino em {$s->workout_lead} min 💪", 'Bora? Toque para começar.', '/treinos?treinar=1');
        }

        if ($workouts && $s->workout_risk) {
            // Sábado de manhã: meta da semana ainda alcançável, mas faltando treinos
            if ($local->dayOfWeek === CarbonImmutable::SATURDAY && $at(9 * 60)) {
                $weekStart = $local->startOfWeek()->toDateString();
                $done = $this->log->dates($user->id, $weekStart, $local->endOfWeek()->toDateString())->count();
                $left = (int) ($user->weekly_workout_goal ?? 3) - $done;
                if ($left > 0 && $left <= 2) {
                    $out[] = $this->make('week_risk', "week:{$today}", $left === 1 ? 'Falta 1 treino para a meta da semana 🎯' : "Faltam {$left} treinos para a meta da semana 🎯", 'Ainda dá tempo neste fim de semana.', '/treinos?treinar=1');
                }
            }
            // 20h: sequência de dias vai quebrar
            if ($at(20 * 60) && ! $trained()) {
                $streak = $this->streakUntil($user, $local->subDay());
                if ($streak >= 2) {
                    $out[] = $this->make('streak', "streak:{$today}", "Mantenha {$streak} dias seguidos 🔥", 'Um treino curto hoje já conta.', '/treinos?treinar=1');
                }
            }
        }

        // Pesagem semanal
        if ($user->hasModule('weight') && $s->weigh_in && $local->dayOfWeek === $s->weigh_day && $at($this->minutes($s->weigh_time))
            && ! Weight::where('user_id', $user->id)->whereDate('date', $today)->exists()) {
            $out[] = $this->make('weigh_in', "weigh:{$today}", 'Hora da pesagem da semana ⚖️', 'Em jejum, depois do banheiro: o gráfico agradece.', '/progresso?aba=peso&registrar=1');
        }

        // Resumo da semana que terminou (domingo, 10h), se houver o que contar
        if ($s->weekly_summary && $local->dayOfWeek === CarbonImmutable::SUNDAY && $at(10 * 60)) {
            $day = CarbonImmutable::parse($today);
            $line = $this->review->line($this->review->for($user, $day->subWeek(), $day));
            if ($line) {
                $out[] = $this->make('weekly_summary', "weekly:{$today}", 'Sua semana em números 📊', $line, '/progresso?aba=resumo&semana='.$day->subWeek()->toDateString());
            }
        }

        // Resumo da noite (21h), só se houve registro no dia
        if ($food && $s->night_summary && $at(21 * 60)) {
            $sum = DiaryEntry::where('user_id', $user->id)->whereDate('date', $today)->selectRaw('SUM(kcal) as kcal, SUM(protein) as protein, COUNT(*) as n')->first();
            if ($sum && $sum->n > 0) {
                $goal = $user->goalFor($today);
                $kcal = number_format((float) $sum->kcal, 0, ',', '.');
                $body = "{$kcal} kcal".($goal ? ' (meta '.number_format($goal->kcal, 0, ',', '.').')' : '').' · '.round((float) $sum->protein).' g de proteína';
                $out[] = $this->make('night_summary', "night:{$today}", 'Seu dia em números 🌙', $body, '/');
            }
        }

        // Jejum: meta concluída e janela fechando em 30 min (só para quem ativou)
        if ($user->hasModule('fasting') && ($s->fast_done || $s->window_closing)) {
            $fs = FastingSetting::where('user_id', $user->id)->where('enabled', true)->first();
            if ($fs) {
                $st = $this->fasting->status($user, $fs, $now);
                $inWindow = fn (CarbonImmutable $t) => $now >= $t && $now < $t->addMinutes(self::WINDOW);
                if ($s->fast_done && $st['state'] === 'fasting' && $inWindow(CarbonImmutable::parse($st['goal_at']))) {
                    $out[] = $this->make('fast_done', 'fast:'.CarbonImmutable::parse($st['since'])->format('YmdHi'), "Jejum de {$st['target_hours']} h concluído 🎉", 'Mandou bem! Quebre o jejum quando quiser, com uma refeição caprichada.', '/jejum');
                }
                if ($s->window_closing && $st['state'] === 'window' && $inWindow(CarbonImmutable::parse($st['window_end'])->subMinutes(30))) {
                    $out[] = $this->make('window_closing', "window:{$today}", 'Sua janela de alimentação fecha em 30 min ⏳', 'Se ainda for comer, é agora.', '/adicionar');
                }
            }
        }

        usort($out, fn ($a, $b) => (self::PRIORITY[$a['type']] ?? 9) <=> (self::PRIORITY[$b['type']] ?? 9));

        return $out;
    }

    /** Dias seguidos com treino terminando em $day */
    private function streakUntil(User $user, CarbonImmutable $day): int
    {
        $set = $this->log->dates($user->id, $day->subDays(60)->toDateString(), $day->toDateString())->flip();
        $streak = 0;
        while (isset($set[$day->toDateString()])) {
            $streak++;
            $day = $day->subDay();
        }

        return $streak;
    }

    /** Está no "não perturbe" agora? (usado também pelas notificações dos grupos) */
    public function isQuiet(NotificationSetting $s, CarbonImmutable $now): bool
    {
        $local = $now->setTimezone($s->timezone ?: config('app.timezone'));

        return $this->quiet($local->hour * 60 + $local->minute, $s);
    }

    private function quiet(int $minute, NotificationSetting $s): bool
    {
        $start = $this->minutes($s->quiet_start);
        $end = $this->minutes($s->quiet_end);
        if ($start === $end) {
            return false;
        }

        return $start < $end ? ($minute >= $start && $minute < $end) : ($minute >= $start || $minute < $end);
    }

    private function minutes(?string $hm): int
    {
        if (! $hm || ! preg_match('/^(\d{1,2}):(\d{2})/', $hm, $m)) {
            return -1;
        }

        return (int) $m[1] * 60 + (int) $m[2];
    }

    private function lower(string $s): string
    {
        return mb_strtolower(mb_substr($s, 0, 1)).mb_substr($s, 1);
    }

    /** "+250 ml" direto da notificação: link assinado, vale por 3 h, não precisa abrir o app */
    private function waterAction(User $user, string $date, int $ml): array
    {
        return [
            'action' => "water{$ml}",
            'title' => "+{$ml} ml",
            'url' => URL::temporarySignedRoute('water.quick', now()->addHours(3), ['user' => $user->id, 'date' => $date, 'ml' => $ml], absolute: false),
        ];
    }

    private function make(string $type, string $key, string $title, string $body, string $url, array $actions = []): array
    {
        return array_filter(compact('type', 'key', 'title', 'body', 'url', 'actions'), fn ($v) => $v !== []);
    }
}
