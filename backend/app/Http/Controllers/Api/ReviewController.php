<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\RealExpenditure;
use App\Services\WeekReview;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/** Aba Resumo: números da semana, gasto real e dicas. */
class ReviewController extends Controller
{
    public function show(Request $request, WeekReview $review, RealExpenditure $real): JsonResponse
    {
        $start = $request->validate(['start' => ['nullable', 'date_format:Y-m-d']])['start'] ?? 'today';
        $user = $request->user();
        $data = $review->for($user, CarbonImmutable::parse($start));

        // Gasto real e dicas são sobre agora: só na semana atual
        return response()->json([
            ...$data,
            'real' => $data['current'] && $user->hasModule('food') && $user->hasModule('weight') ? $real->for($user) : null,
            'insights' => $data['current'] ? $review->insights($user) : [],
        ]);
    }

    public function dismiss(Request $request, string $type): JsonResponse
    {
        validator(['type' => $type], ['type' => [Rule::in(WeekReview::INSIGHTS)]])->validate();
        DB::table('insight_dismissals')->updateOrInsert(['user_id' => $request->user()->id, 'type' => $type], ['dismissed_on' => now()->toDateString()]);

        return response()->json(['ok' => true]);
    }

    /**
     * A pessoa aceitou o gasto real: passa a valer em todas as telas e, se houver, a meta sugerida também.
     * Devolve o que valia antes, para o Desfazer.
     */
    public function applyExpenditure(Request $request, RealExpenditure $real): JsonResponse
    {
        $user = $request->user();
        $r = $real->for($user);
        if ($r['state'] !== 'ready') {
            throw ValidationException::withMessages(['real' => 'Ainda faltam registros para calcular seu gasto real.']);
        }
        $previous = ['factor' => $user->energy_factor, 'goal' => null];
        $user->update(['energy_factor' => $r['factor']]);
        if ($r['suggested_kcal']) {
            $previous['goal'] = $user->changeDailyCalories($r['suggested_kcal']);
        }

        return response()->json(['real' => $r['real'], 'goal_kcal' => $r['suggested_kcal'], 'previous' => $previous]);
    }

    /** Desfazer ou voltar para a fórmula (factor nulo) */
    public function setExpenditure(Request $request): JsonResponse
    {
        $data = $request->validate(['factor' => ['present', 'nullable', 'numeric', 'between:0.5,1.6']]);
        $request->user()->update(['energy_factor' => $data['factor']]);

        return response()->json(['ok' => true]);
    }
}
