<?php

namespace App\Services;

use App\Exceptions\AiReadException;
use App\Models\Food;
use App\Models\User;
use Illuminate\Support\Facades\Cache;

/**
 * Lê a foto de um prato: quais alimentos e quanto de cada um.
 * O modelo escolhe cada alimento na tabela do app (TACO), então os nutrientes vêm da tabela.
 * Só o que não existe nela usa os valores estimados. Nada é registrado aqui: a pessoa confere antes.
 */
class PlateReader
{
    /** Marca dos alimentos criados com valores estimados (para reaproveitar na próxima foto) */
    public const ESTIMATED_BRAND = 'Estimado por foto';

    private const MAX_ITEMS = 15;

    private const PROMPT = <<<'TXT'
    Você estima o que há num prato de comida brasileiro a partir de uma foto. O resultado entra no diário alimentar da pessoa depois que ela confere, então erros de quantidade importam mais que detalhes de nome.

    Para cada alimento visível, preencha um item:
    - name: nome curto em português, como a pessoa diria (ex.: "Arroz branco", "Feijão carioca", "Frango grelhado").
    - food_id: o número do alimento correspondente na tabela abaixo, no preparo em que ele está na foto (cozido, frito, grelhado, cru). Use null quando nada na tabela for realmente esse alimento: um parecido com calorias bem diferentes é pior que null.
    - grams: peso em gramas da parte comestível que está no prato (ml para bebidas). Estime pelo volume: compare com o tamanho do prato (raso comum ~26 cm), dos talheres, do copo e das mãos, e considere a altura do monte. Referências: 1 colher de servir de arroz ~45 g, 1 concha média de feijão ~90 g, 1 filé de frango médio ~110 g, 1 ovo ~50 g, 1 fatia de pão de forma ~25 g.
    - measure: a mesma quantidade em medida caseira, curta (ex.: "4 colheres de sopa", "1 filé médio").
    - unit: "ml" para bebidas e sopas líquidas, senão "g".
    - sure: false se o alimento ou a quantidade for um palpite (escondido, coberto por molho, ângulo ruim).
    - kcal, carbs, protein, fat, sodium_mg e fiber: valores por 100 g (ou 100 ml) desse alimento pronto, pelo seu conhecimento. Preencha sempre, mesmo com food_id.

    Regras:
    - Separe os componentes do prato (arroz, feijão, carne, salada). Preparações únicas ficam num item só (ex.: lasanha, estrogonofe, pizza, feijoada).
    - Some o que aparece repetido num item só (ex.: 3 pães de queijo → um item com o peso total).
    - Fritura e carne com a gordura do preparo já estão nos itens fritos ou grelhados da tabela. Acrescente azeite, manteiga, molho ou maionese como item só quando estiverem visíveis.
    - Ignore enfeites e temperos salpicados (cheiro-verde, gergelim): menos de 5 g não muda a conta.
    - Não inclua o que não aparece na foto. Se a pessoa escrever uma observação, ela vale mais que a sua impressão visual.
    - is_food = false se não houver comida na foto; explique em problem (português, uma frase curta e gentil, dizendo que foto tirar). Com comida, problem = null.

    Tabela de alimentos (número e nome):

    TXT;

    public function __construct(private AiReader $reader) {}

    /**
     * @param  array<string, mixed>  $photo  AiReader::file()
     * @return list<array{name: string, food: array<string, mixed>|null, estimate: array<string, mixed>|null, grams: float, unit: 'g'|'ml', measure: ?string, sure: bool}>
     */
    public function read(User $user, array $photo, ?string $note = null): array
    {
        $ask = 'O que há neste prato e quanto de cada coisa?';
        if ($note) {
            $ask .= "\n\nObservação da pessoa sobre o prato: {$note}";
        }
        $d = $this->reader->read($user, 'plate', [$photo], self::PROMPT.$this->table(), $ask, self::schema(), 'medium');

        $items = array_slice(array_filter($d['items'] ?? [], fn ($i) => is_array($i) && ($i['grams'] ?? 0) > 0 && trim((string) ($i['name'] ?? '')) !== ''), 0, self::MAX_ITEMS);
        if (! ($d['is_food'] ?? false) || ! $items) {
            $problem = is_string($d['problem'] ?? null) ? trim($d['problem']) : '';
            throw new AiReadException($problem !== '' ? mb_substr($problem, 0, 200) : 'Não encontrei comida nesta foto. Tente de cima, com boa luz.');
        }

        // Só aceita números que existem mesmo na tabela
        $foods = Food::whereNull('user_id')->where('source', 'taco')->with('portions')->find(array_filter(array_column($items, 'food_id')))->keyBy('id');
        $mine = $user->foods()->where('brand', self::ESTIMATED_BRAND)->with('portions')->get()->keyBy(fn (Food $f) => Food::normalize($f->name));

        return array_values(array_map(fn (array $i) => $this->item($user, $i, $foods->get($i['food_id'] ?? 0), $mine->get(Food::normalize($i['name']))), $items));
    }

    /**
     * @param  array<string, mixed>  $i
     * @return array<string, mixed>
     */
    private function item(User $user, array $i, ?Food $food, ?Food $mine): array
    {
        $value = fn (string $k, float $max): float => round(min($max, max(0, (float) ($i[$k] ?? 0))), 1);
        $estimate = ['kcal' => $value('kcal', 900), 'carbs' => $value('carbs', 100), 'protein' => $value('protein', 100), 'fat' => $value('fat', 100), 'sodium' => $value('sodium_mg', 40000), 'fiber' => $value('fiber', 100)];
        $sure = (bool) ($i['sure'] ?? false);

        // A tabela e a estimativa discordam muito: pode ser o alimento errado, então pede para conferir
        if ($food && $food->base_qty > 0) {
            $per100 = $food->kcal / $food->base_qty * 100;
            if (abs($per100 - $estimate['kcal']) > max(60, $per100 * 0.6)) {
                $sure = false;
            }
        }
        $found = $food ?? $mine;
        $name = mb_substr(trim((string) $i['name']), 0, 120);

        return [
            'name' => $name,
            'food' => $found?->detailFor($user),
            'estimate' => $found ? null : ['name' => $name, 'brand' => self::ESTIMATED_BRAND, 'base_qty' => 100, 'base_unit' => ($i['unit'] ?? 'g') === 'ml' ? 'ml' : 'g', ...$estimate],
            'grams' => round(min(3000, (float) $i['grams'])),
            'unit' => $found ? $found->base_unit : (($i['unit'] ?? 'g') === 'ml' ? 'ml' : 'g'),
            'measure' => is_string($i['measure'] ?? null) && trim($i['measure']) !== '' ? mb_substr(trim($i['measure']), 0, 60) : null,
            'sure' => $sure,
        ];
    }

    /** Alimentos da TACO, um por linha (a ordem fixa aproveita o cache do modelo) */
    private function table(): string
    {
        return Cache::remember('ai.food_table.v1', now()->addDay(), fn () => Food::whereNull('user_id')->where('source', 'taco')->orderBy('id')->get(['id', 'name', 'display_name'])
            ->map(fn (Food $f) => "{$f->id} {$f->label()}")->implode("\n"));
    }

    /** @return array<string, mixed> */
    private static function schema(): array
    {
        $num = ['type' => 'number'];
        $item = [
            'name' => ['type' => 'string'],
            'food_id' => ['type' => ['integer', 'null']],
            'grams' => $num,
            'measure' => ['type' => ['string', 'null']],
            'unit' => ['type' => 'string', 'enum' => ['g', 'ml']],
            'sure' => ['type' => 'boolean'],
            'kcal' => $num,
            'carbs' => $num,
            'protein' => $num,
            'fat' => $num,
            'sodium_mg' => $num,
            'fiber' => $num,
        ];
        $object = fn (array $props) => ['type' => 'object', 'properties' => $props, 'required' => array_keys($props), 'additionalProperties' => false];

        return $object([
            'is_food' => ['type' => 'boolean'],
            'problem' => ['type' => ['string', 'null']],
            'items' => ['type' => 'array', 'items' => $object($item)],
        ]);
    }
}
