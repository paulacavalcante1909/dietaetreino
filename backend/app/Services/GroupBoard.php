<?php

namespace App\Services;

use App\Models\Group;
use App\Models\GroupMember;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * Placar do grupo: treinos compartilhados (regra do grupo: 1 ponto por dia ou cada treino conta),
 * só treino com foto (ou percurso do GPS) e (se houver regra) com o mínimo de minutos, dentro do período.
 * Empate: fica na frente quem chegou primeiro àquela pontuação.
 */
class GroupBoard
{
    /**
     * @param  'all'|'month'  $period  grupo sem fim: placar do mês ou geral
     * @return list<array{position: int, points: int, user: array{id: int, name: string, avatar_url: ?string}}>
     */
    public function board(Group $group, string $period = 'all'): array
    {
        [$from, $to] = $this->range($group, $period);

        $rows = DB::table('group_posts as p')
            ->join('workout_sessions as s', 's.id', '=', 'p.session_id')
            // Prova do treino: foto ou percurso do GPS
            ->where(fn ($q) => $q
                ->whereExists(fn ($e) => $e->from('checkins as c')->whereColumn('c.session_id', 's.id')->whereNotNull('c.photo_path'))
                ->orWhereExists(fn ($e) => $e->from('workout_routes as r')->whereColumn('r.workout_session_id', 's.id')))
            ->where('p.group_id', $group->id)
            ->whereBetween('s.date', [$from, $to])
            ->where('s.duration_seconds', '>=', $group->min_minutes * 60)
            ->select('p.user_id', 's.date', 'p.created_at')
            ->get();

        // "day": vários treinos no mesmo dia valem 1 ponto (conta o primeiro); "workout": cada treino vale 1
        $points = $group->scoring === 'workout'
            ? $rows
            : $rows->groupBy(fn ($r) => $r->user_id.'|'.$r->date)->map(fn ($d) => $d->sortBy('created_at')->first())->values();
        $scores = $points->groupBy('user_id')->map(fn ($d) => ['points' => $d->count(), 'reached_at' => $d->max('created_at')]);

        $rows = $group->members()->with('user:id,name,avatar_path')->get()
            ->map(fn (GroupMember $m) => [
                'points' => $scores[$m->user_id]['points'] ?? 0,
                'reached_at' => $scores[$m->user_id]['reached_at'] ?? null,
                'user' => ['id' => $m->user->id, 'name' => $m->user->name, 'avatar_url' => $m->user->avatar_url],
            ])
            ->sort(fn ($a, $b) => [$b['points'], $a['reached_at'] ?? '9999', $a['user']['name']] <=> [$a['points'], $b['reached_at'] ?? '9999', $b['user']['name']])
            ->values();

        // Posição com empate real (mesmos pontos e sem desempate) não acontece: o horário desempata
        return $rows->map(fn ($r, $i) => ['position' => $i + 1, 'points' => $r['points'], 'user' => $r['user']])->all();
    }

    /** @return array{0: string, 1: string} */
    public function range(Group $group, string $period = 'all'): array
    {
        $today = CarbonImmutable::today();
        $from = $group->starts_on->toDateString();
        $to = min($group->ends_on?->toDateString() ?? $today->toDateString(), $today->toDateString());
        if ($period === 'month' && ! $group->ends_on) {
            $from = max($from, $today->startOfMonth()->toDateString());
        }

        return [$from, $to];
    }
}
