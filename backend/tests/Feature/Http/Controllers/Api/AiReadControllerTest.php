<?php

namespace Tests\Feature\Http\Controllers\Api;

use App\Exceptions\AiReadException;
use App\Models\AiUsage;
use App\Models\Exercise;
use App\Models\Food;
use App\Models\User;
use App\Models\Workout;
use App\Services\AiReader;
use App\Services\PlateReader;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Testing\TestResponse;
use Mockery\MockInterface;
use Tests\TestCase;

class AiReadControllerTest extends TestCase
{
    use LazilyRefreshDatabase;

    /** A IA responde isto (sem chamar a API de verdade) */
    private function aiAnswers(array $data): void
    {
        $this->mock(AiReader::class, fn (MockInterface $m) => $m->shouldReceive('read')->andReturn($data));
    }

    private function send(User $user, string $path, array $data = []): TestResponse
    {
        return $this->actingAs($user)->post("/api/foods/{$path}", ['photo' => UploadedFile::fake()->image('foto.jpg'), ...$data], ['Accept' => 'application/json']);
    }

    private function item(array $data = []): array
    {
        return ['name' => 'Arroz branco', 'food_id' => null, 'grams' => 150, 'measure' => '3 colheres de servir', 'unit' => 'g', 'sure' => true, 'kcal' => 128, 'carbs' => 28, 'protein' => 2.5, 'fat' => 0.2, 'sodium_mg' => 1, 'fiber' => 1.6, ...$data];
    }

    private function taco(string $name, float $kcal): Food
    {
        return Food::forceCreate(['source' => 'taco', 'name' => $name, 'base_qty' => 100, 'base_unit' => 'g', 'kcal' => $kcal, 'carbs' => 28, 'protein' => 2.5, 'fat' => 0.2, 'sodium' => 1]);
    }

    public function test_plate_uses_the_food_table_and_estimates_only_what_is_missing(): void
    {
        $user = User::factory()->create();
        $rice = $this->taco('Arroz, tipo 1, cozido', 128);
        $private = Food::forceCreate(['user_id' => User::factory()->create()->id, 'source' => 'manual', 'name' => 'De outra pessoa', 'base_qty' => 100, 'base_unit' => 'g', 'kcal' => 100, 'carbs' => 1, 'protein' => 1, 'fat' => 1, 'sodium' => 1]);
        $this->aiAnswers(['is_food' => true, 'problem' => null, 'items' => [
            $this->item(['food_id' => $rice->id]),
            $this->item(['name' => 'Cappuccino', 'grams' => 200, 'unit' => 'ml', 'kcal' => 50]),
            $this->item(['name' => 'Inventado', 'food_id' => 999999]),
            $this->item(['name' => 'Alheio', 'food_id' => $private->id]),
            $this->item(['name' => 'Vazio', 'grams' => 0]),
        ]]);

        $items = $this->send($user, 'plate')->assertOk()->json('items');
        $this->assertSame(['Arroz branco', 'Cappuccino', 'Inventado', 'Alheio'], array_column($items, 'name'));
        $this->assertSame($rice->id, $items[0]['food']['id']);
        $this->assertNull($items[0]['estimate']);
        $this->assertSame([null, 'ml', PlateReader::ESTIMATED_BRAND], [$items[1]['food'], $items[1]['unit'], $items[1]['estimate']['brand']]);
        $this->assertNull($items[2]['food']); // número que não existe na tabela
        $this->assertNull($items[3]['food']); // alimento de outra pessoa

        // O estimado vira alimento da pessoa e é reaproveitado na próxima foto
        $id = $this->postJson('/api/foods', $items[1]['estimate'])->assertCreated()->json('food.id');
        $this->assertSame($id, $this->send($user, 'plate')->json('items.1.food.id'));
        $this->assertDatabaseCount('diary_entries', 0); // nada é registrado sozinho
    }

    public function test_plate_asks_to_check_when_table_and_estimate_disagree(): void
    {
        $fried = $this->taco('Batata, inglesa, frita', 267);
        $this->aiAnswers(['is_food' => true, 'problem' => null, 'items' => [$this->item(['name' => 'Batata cozida', 'food_id' => $fried->id, 'kcal' => 52])]]);

        $this->send(User::factory()->create(), 'plate')->assertOk()->assertJsonPath('items.0.sure', false);
    }

    public function test_photo_without_food_explains_what_to_do(): void
    {
        $this->aiAnswers(['is_food' => false, 'problem' => 'A foto mostra um teclado.', 'items' => []]);
        $this->send(User::factory()->create(), 'plate')->assertUnprocessable()->assertJsonPath('message', 'A foto mostra um teclado.');
    }

    public function test_label_returns_the_values_or_the_problem(): void
    {
        $label = ['readable' => true, 'problem' => null, 'name' => null, 'brand' => ' Marca ', 'basis_qty' => 100, 'basis_unit' => 'g', 'serving_qty' => 30, 'serving_label' => '3 biscoitos', 'kcal' => 386, 'carbs' => 70, 'protein' => -1, 'fat' => 8, 'sodium_mg' => 120, 'fiber' => null];
        $this->aiAnswers($label);
        $this->send(User::factory()->create(), 'label')->assertOk()
            ->assertJsonPath('label.kcal', 386)->assertJsonPath('label.brand', 'Marca')->assertJsonPath('label.protein', null)->assertJsonPath('label.serving_label', '3 biscoitos');
    }

    public function test_unreadable_label_explains_the_problem(): void
    {
        $this->aiAnswers(['readable' => false, 'problem' => 'A foto está desfocada.']);
        $this->send(User::factory()->create(), 'label')->assertUnprocessable()->assertJsonPath('message', 'A foto está desfocada.');
    }

    public function test_daily_limits_per_person_and_in_total(): void
    {
        config(['services.anthropic.key' => 'test-key', 'services.anthropic.daily_limit' => 2, 'services.anthropic.daily_total' => 3]);
        $ana = User::factory()->create();
        $use = fn (User $u, string $at = 'now') => AiUsage::forceCreate(['user_id' => $u->id, 'kind' => 'plate', 'model' => 'm', 'created_at' => now()->parse($at)]);

        $use($ana, '-1 day'); // ontem não conta
        $use($ana);
        $this->actingAs($ana)->getJson('/api/ai')->assertExactJson(['available' => true, 'remaining' => 1]);
        $use($ana);
        $this->send($ana, 'plate')->assertStatus(429);

        $bia = User::factory()->create();
        $this->assertSame(2, app(AiReader::class)->remaining($bia));
        $use(User::factory()->create());
        $this->assertSame(0, app(AiReader::class)->remaining($bia)); // teto geral do dia
    }

    public function test_without_api_key_the_feature_is_hidden_and_refuses(): void
    {
        config(['services.anthropic.key' => null]);
        $user = User::factory()->create();
        $this->actingAs($user)->getJson('/api/ai')->assertExactJson(['available' => false, 'remaining' => 0]);
        $this->send($user, 'plate')->assertStatus(503);
        $this->send($user, 'label')->assertStatus(503);
    }

    public function test_only_photos_are_accepted_and_failures_have_a_clear_message(): void
    {
        $user = User::factory()->create();
        $this->send($user, 'plate', ['photo' => UploadedFile::fake()->create('a.pdf', 10, 'application/pdf')])->assertJsonValidationErrors('photo');

        $this->mock(AiReader::class, fn (MockInterface $m) => $m->shouldReceive('read')->andThrow(new AiReadException('Tente de novo em instantes.', 503)));
        $this->send($user, 'plate')->assertStatus(503)->assertJsonPath('message', 'Tente de novo em instantes.');
    }

    private function exercise(array $data = []): array
    {
        return ['written' => 'Supino reto', 'exercise_id' => null, 'name' => 'Supino reto', 'muscle_group' => 'peito', 'sets' => 3, 'reps' => '12', 'notes' => null, 'sure' => true, ...$data];
    }

    private function library(string $name, string $group, ?User $owner = null): Exercise
    {
        return Exercise::forceCreate(['user_id' => $owner?->id, 'name' => $name, 'muscle_group' => $group]);
    }

    public function test_workout_sheet_becomes_workouts_linked_to_the_library(): void
    {
        $user = User::factory()->create();
        $bench = $this->library('Supino reto com barra (teste)', 'peito');
        $foreign = $this->library('De outra pessoa', 'costas', User::factory()->create());
        $this->aiAnswers(['is_workout' => true, 'problem' => null, 'days_per_week' => 4, 'workouts' => [
            ['title' => 'Peito', 'items' => [
                $this->exercise(['exercise_id' => $bench->id, 'notes' => '20 kg']),
                $this->exercise(['written' => 'Puxada maluca', 'name' => 'Puxada maluca no elástico', 'muscle_group' => 'costas', 'sets' => 50, 'reps' => '']),
                $this->exercise(['name' => 'Alheio', 'exercise_id' => $foreign->id]),
            ]],
            ['title' => 'Vazio', 'items' => []],
        ]]);

        $r = $this->actingAs($user)->postJson('/api/workouts/read', ['text' => 'Treino A: supino 3x12'])->assertOk()->json();
        $this->assertSame(4, $r['days_per_week']);
        $this->assertCount(1, $r['workouts']); // treino sem exercício não entra
        [$a, $b, $c] = $r['workouts'][0]['items'];
        $this->assertSame([$bench->id, '20 kg'], [$a['exercise']['id'], $a['notes']]);
        $this->assertSame([null, 'Puxada maluca no elástico', 10, '12', false], [$b['exercise'], $b['name'], $b['sets'], $b['reps'], $b['sure']]);
        $this->assertNull($c['exercise']); // exercício de outra pessoa
        $this->assertDatabaseCount('workouts', 0); // nada é salvo sozinho
    }

    public function test_workout_sheet_accepts_photos_pdf_or_text_and_explains_problems(): void
    {
        $user = User::factory()->create();
        $this->actingAs($user)->postJson('/api/workouts/read', [])->assertJsonValidationErrors('text');
        $post = fn (array $files) => $this->actingAs($user)->post('/api/workouts/read', ['files' => $files], ['Accept' => 'application/json']);
        $post([UploadedFile::fake()->create('treino.docx', 10)])->assertJsonValidationErrors('files.0');
        $post(array_fill(0, 5, UploadedFile::fake()->image('a.jpg')))->assertJsonValidationErrors('files');

        $this->aiAnswers(['is_workout' => false, 'problem' => 'Isto é uma receita de bolo.', 'days_per_week' => null, 'workouts' => []]);
        $post([UploadedFile::fake()->image('a.jpg'), UploadedFile::fake()->create('b.pdf', 10, 'application/pdf')])->assertUnprocessable()->assertJsonPath('message', 'Isto é uma receita de bolo.');
    }

    public function test_checked_sheet_is_added_or_replaces_the_current_one(): void
    {
        $user = User::factory()->create();
        $bench = $this->library('Supino reto com barra (teste)', 'peito');
        $new = ['exercise_id' => null, 'name' => 'Puxada no elástico', 'muscle_group' => 'costas', 'sets' => 3, 'reps' => '8-12', 'notes' => 'devagar'];
        $body = fn (string $mode) => ['mode' => $mode, 'workouts' => [
            ['title' => 'Peito', 'items' => [['exercise_id' => $bench->id, 'sets' => 4, 'reps' => '10'], $new]],
            ['title' => null, 'items' => [$new]],
        ]];

        $this->actingAs($user)->postJson('/api/workouts/import', $body('add'))->assertCreated()
            ->assertJsonPath('workouts.0.name', 'Treino A - Peito')->assertJsonPath('workouts.1.name', 'Treino B')->assertJsonPath('workouts.0.items.1.notes', 'devagar');
        $this->assertSame(1, Exercise::where('user_id', $user->id)->count()); // o mesmo exercício novo é criado uma vez só

        $this->postJson('/api/workouts/import', $body('add'))->assertJsonPath('workouts.0.name', 'Treino C - Peito');
        $this->postJson('/api/workouts/import', $body('replace'))->assertJsonPath('workouts.0.name', 'Treino A - Peito');
        $this->assertSame(2, Workout::where('user_id', $user->id)->count());

        $foreign = $this->library('De outra pessoa', 'costas', User::factory()->create());
        $this->postJson('/api/workouts/import', ['mode' => 'replace', 'workouts' => [['title' => 'X', 'items' => [['exercise_id' => $foreign->id, 'sets' => 3, 'reps' => '10']]]]])->assertUnprocessable();
        $this->assertSame(2, Workout::where('user_id', $user->id)->count()); // a ficha atual não se perde
    }
}
