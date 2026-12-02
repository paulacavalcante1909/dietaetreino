<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\WeightGoal;
use App\Services\WeightGoalCoach;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

/** Meta de peso com data: ver, simular (antes de salvar), salvar, apagar e ajustar a meta de calorias. */
class WeightGoalController extends Controller
{
    public function __construct(private WeightGoalCoach $coach) {}

    public function show(Request $request): JsonResponse
    {
        $user = $request->user();
        $goal = WeightGoal::where('user_id', $user->id)->latest('id')->first();

        return response()->json([
            'goal' => $goal,
            'status' => $goal ? $this->coach->status($user, $goal) : null,
            'current_kg' => $this->coach->current($user),
            'trend' => $this->coach->trend($user)->take(-120)->values(),
        ]);
    }

    /** Simula a meta (quanto falta, ritmo, calorias/dia, viabilidade) sem salvar */
    public function preview(Request $request): JsonResponse
    {
        [$current, $target, $date] = $this->input($request);

        return response()->json(['plan' => $this->coach->plan($request->user(), $current, $target, $date)]);
    }

    public function store(Request $request): JsonResponse
    {
        [$current, $target, $date] = $this->input($request);
        $plan = $this->coach->plan($request->user(), $current, $target, $date);
        if ($plan['below_healthy']) {
            throw ValidationException::withMessages(['target_kg' => "Para a sua altura, o peso saudável mínimo é {$plan['min_healthy_kg']} kg."]);
        }
        $goal = new WeightGoal(['start_kg' => round($current, 1), 'target_kg' => $target, 'start_date' => now()->toDateString(), 'target_date' => $date->toDateString()]);
        $goal->user_id = $request->user()->id;
        $goal->save();

        return $this->show($request);
    }

    public function destroy(Request $request): JsonResponse
    {
        WeightGoal::where('user_id', $request->user()->id)->delete();

        return response()->json(['ok' => true]);
    }

    /**
     * "Ajustar minha meta de calorias": nova meta a partir de hoje (proteína mantida; carboidrato e gordura
     * acompanham). Devolve a meta anterior para o Desfazer.
     */
    public function applyCalories(Request $request): JsonResponse
    {
        $kcal = (int) $request->validate(['kcal' => ['required', 'integer', 'min:1000', 'max:6000']])['kcal'];
        $user = $request->user();
        $old = $user->goalFor(now()->toDateString()) ?? throw ValidationException::withMessages(['kcal' => 'Defina suas metas diárias primeiro.']);

        $rest = max(1, $old->kcal - $old->protein_g * 4);
        $scale = max(0, $kcal - $old->protein_g * 4) / $rest;
        $data = [
            ...$old->only('kcal_mode', 'protein_g', 'sodium_mg', 'fiber_g', 'water_ml'),
            'kcal' => $kcal,
            'carbs_g' => round($old->carbs_g * $scale),
            'fat_g' => round($old->fat_g * $scale),
        ];
        $previous = $old->only('kcal', 'kcal_mode', 'carbs_g', 'protein_g', 'fat_g', 'sodium_mg', 'fiber_g', 'water_ml');
        $goal = $user->goals()->updateOrCreate(['valid_from' => now()->toDateString()], $data);

        return response()->json(['goal' => $goal->fresh(), 'previous' => $previous]);
    }

    /** @return array{0: float, 1: float, 2: CarbonImmutable} */
    private function input(Request $request): array
    {
        $data = $request->validate([
            'target_kg' => ['required', 'numeric', 'between:30,300'],
            'target_date' => ['required', 'date_format:Y-m-d', 'after:today', 'before:+3 years'],
        ], ['target_date.after' => 'Escolha uma data no futuro.']);
        $current = $this->coach->current($request->user()) ?? throw ValidationException::withMessages(['target_kg' => 'Registre seu peso de hoje para definir a meta.']);
        if (abs($current - (float) $data['target_kg']) < 0.5) {
            throw ValidationException::withMessages(['target_kg' => 'Você já está nesse peso. Para manter, use a meta de calorias de manutenção.']);
        }

        return [$current, (float) $data['target_kg'], CarbonImmutable::parse($data['target_date'])];
    }
}
