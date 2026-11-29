<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Exercise;
use App\Models\Workout;
use App\Support\WorkoutTemplates;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/** Fichas prontas: listar e copiar para a ficha da pessoa (adicionar ou substituir). */
class WorkoutTemplateController extends Controller
{
    public function index(): JsonResponse
    {
        $exercises = $this->exercises();

        return response()->json(['templates' => collect(WorkoutTemplates::all())->map(fn (array $t) => [
            ...collect($t)->except('workouts')->all(),
            'workouts' => collect($t['workouts'])->map(fn (array $w) => [
                'title' => $w['title'],
                'items' => $this->items($w['items'], $exercises)->map(fn (array $i) => [
                    'sets' => $i['sets'], 'reps' => $i['reps'],
                    'exercise' => $i['exercise']->only('id', 'name', 'image', 'muscle_group'),
                ])->values(),
            ])->values(),
        ])->values()]);
    }

    public function copy(Request $request, string $slug): JsonResponse
    {
        $template = WorkoutTemplates::find($slug) ?? abort(404);
        $mode = $request->validate(['mode' => ['required', Rule::in(['add', 'replace'])]])['mode'];
        $user = $request->user();
        $exercises = $this->exercises();

        $created = DB::transaction(function () use ($user, $template, $mode, $exercises) {
            if ($mode === 'replace') {
                // Treinos já feitos continuam no histórico (ficam com o nome salvo no registro)
                Workout::where('user_id', $user->id)->get()->each->delete();
            }
            $start = Workout::where('user_id', $user->id)->count();
            $created = [];
            foreach ($template['workouts'] as $i => $w) {
                $n = $start + $i;
                $letter = $n < 26 ? chr(65 + $n) : (string) ($n + 1);
                $workout = new Workout(['name' => mb_substr("Treino {$letter} - {$w['title']}", 0, 80), 'position' => $n]);
                $workout->user_id = $user->id;
                $workout->save();
                foreach ($this->items($w['items'], $exercises)->values() as $pos => $item) {
                    $workout->items()->create(['exercise_id' => $item['exercise']->id, 'position' => $pos, 'sets' => $item['sets'], 'reps' => $item['reps'], 'notes' => null]);
                }
                $created[] = $workout->load('items.exercise');
            }

            return $created;
        });

        return response()->json(['workouts' => $created, 'days' => $template['days']], 201);
    }

    /** Exercícios da biblioteca, por nome */
    private function exercises(): Collection
    {
        return Exercise::whereNull('user_id')->get()->keyBy('name');
    }

    /**
     * Itens com o exercício resolvido; nome que não existir na biblioteca é ignorado (e avisado no log).
     *
     * @param  list<array{0: string, 1: int, 2: string}>  $items
     */
    private function items(array $items, Collection $exercises): Collection
    {
        return collect($items)->map(function (array $i) use ($exercises) {
            $exercise = $exercises->get($i[0]);
            if (! $exercise) {
                logger()->warning('Ficha pronta com exercício inexistente', ['name' => $i[0]]);

                return null;
            }

            return ['exercise' => $exercise, 'sets' => $i[1], 'reps' => $i[2]];
        })->filter();
    }
}
