<?php

namespace Tests\Feature\Http\Controllers\Api;

use App\Models\Exercise;
use App\Models\User;
use App\Models\Workout;
use App\Support\WorkoutTemplates;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Tests\TestCase;

class WorkoutTemplateControllerTest extends TestCase
{
    use LazilyRefreshDatabase;

    /** Cria na biblioteca os exercícios de uma ficha pronta */
    private function seedExercises(string $slug): void
    {
        foreach (WorkoutTemplates::find($slug)['workouts'] as $w) {
            foreach ($w['items'] as [$name]) {
                Exercise::firstOrCreate(['name' => $name], ['muscle_group' => 'peito']);
            }
        }
    }

    public function test_lists_templates_with_their_exercises(): void
    {
        $this->seedExercises('em-casa');

        $templates = $this->actingAs(User::factory()->create())->getJson('/api/workout-templates')
            ->assertOk()->json('templates');

        $casa = collect($templates)->firstWhere('slug', 'em-casa');
        $this->assertSame('Em casa, sem equipamento', $casa['name']);
        $this->assertCount(8, $casa['workouts'][0]['items']);
        $this->assertSame('Polichinelo', $casa['workouts'][0]['items'][0]['exercise']['name']);
    }

    public function test_adding_a_template_continues_the_letters_of_my_workouts(): void
    {
        $this->seedExercises('ab-superiores-inferiores');
        $user = User::factory()->create();
        $this->actingAs($user)->postJson('/api/workouts', ['name' => 'Treino A - Meu'])->assertCreated();

        $this->actingAs($user)->postJson('/api/workout-templates/ab-superiores-inferiores/copy', ['mode' => 'add'])
            ->assertCreated()
            ->assertJsonPath('days', 4)
            ->assertJsonPath('workouts.0.name', 'Treino B - Superiores')
            ->assertJsonPath('workouts.1.name', 'Treino C - Inferiores');

        $this->assertSame(3, Workout::where('user_id', $user->id)->count());
        $this->assertSame(6, Workout::where('name', 'Treino C - Inferiores')->first()->items()->count());
    }

    public function test_replacing_my_workouts_starts_again_from_a(): void
    {
        $this->seedExercises('abc-classico');
        $user = User::factory()->create();
        $this->actingAs($user)->postJson('/api/workouts', ['name' => 'Antigo'])->assertCreated();

        $this->actingAs($user)->postJson('/api/workout-templates/abc-classico/copy', ['mode' => 'replace'])
            ->assertCreated()
            ->assertJsonPath('workouts.0.name', 'Treino A - Peito, ombro e tríceps');

        $this->assertSame(['Treino A - Peito, ombro e tríceps', 'Treino B - Costas e bíceps', 'Treino C - Pernas'], Workout::where('user_id', $user->id)->orderBy('position')->pluck('name')->all());
    }

    public function test_unknown_template_is_not_found(): void
    {
        $this->actingAs(User::factory()->create())->postJson('/api/workout-templates/nao-existe/copy', ['mode' => 'add'])->assertNotFound();
    }
}
