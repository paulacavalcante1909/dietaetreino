<?php

namespace App\Services;

use App\Exceptions\AiReadException;
use App\Models\User;

/** Lê a foto de uma tabela nutricional (padrão ANVISA) e devolve os valores para o cadastro de alimento. */
class NutritionLabelReader
{
    private const PROMPT = <<<'TXT'
    Você lê fotos de tabelas de informação nutricional de alimentos brasileiros (padrão ANVISA) e preenche o JSON.

    - Se houver coluna "100 g" ou "100 ml", use-a como base (basis_qty = 100). Se não houver, use a coluna da porção (basis_qty = tamanho da porção).
    - basis_unit: "ml" para líquidos (porção em ml), senão "g".
    - serving_qty e serving_label: a porção declarada no rótulo (ex.: 30 g, "2 fatias"). serving_label em português, curto, começando com a quantidade (ex.: "2 fatias", "1 copo"). Use null se não estiver escrito.
    - Vírgula decimal vira número (ex.: "3,5" → 3.5). "0", "zero" ou "não contém" → 0.
    - carbs = carboidratos totais; fat = gorduras totais; sodium_mg em miligramas; fiber = fibra alimentar. Ignore %VD. kcal em quilocalorias, não em kJ.
    - Se um valor não aparecer na foto, use null: um valor inventado vai parar no diário da pessoa.
    - readable = false se a imagem não for uma tabela nutricional ou estiver ilegível; explique em problem (português, uma frase curta, dizendo o que fazer).
    - name e brand: só se aparecerem na foto; senão null.
    TXT;

    public function __construct(private AiReader $reader) {}

    /**
     * @param  array<string, mixed>  $photo  AiReader::file()
     * @return array{name: ?string, brand: ?string, basis_qty: ?float, basis_unit: 'g'|'ml', serving_qty: ?float, serving_label: ?string, kcal: ?float, carbs: ?float, protein: ?float, fat: ?float, sodium_mg: ?float, fiber: ?float}
     */
    public function read(User $user, array $photo): array
    {
        $d = $this->reader->read($user, 'label', [$photo], self::PROMPT, 'Leia a tabela nutricional desta foto.', self::schema());

        $n = fn (string $k): ?float => isset($d[$k]) && is_numeric($d[$k]) && $d[$k] >= 0 ? round((float) $d[$k], 2) : null;
        $s = fn (string $k): ?string => isset($d[$k]) && is_string($d[$k]) && trim($d[$k]) !== '' ? mb_substr(trim($d[$k]), 0, 120) : null;

        if (! ($d['readable'] ?? false) || ($n('kcal') === null && $n('carbs') === null)) {
            throw new AiReadException($s('problem') ?? 'Não consegui ler a tabela. Tente mais perto, com boa luz.');
        }

        return [
            'name' => $s('name'),
            'brand' => $s('brand'),
            'basis_qty' => $n('basis_qty') ?: null,
            'basis_unit' => ($d['basis_unit'] ?? 'g') === 'ml' ? 'ml' : 'g',
            'serving_qty' => $n('serving_qty') ?: null,
            'serving_label' => $s('serving_label') !== null ? mb_substr($s('serving_label'), 0, 60) : null,
            'kcal' => $n('kcal'),
            'carbs' => $n('carbs'),
            'protein' => $n('protein'),
            'fat' => $n('fat'),
            'sodium_mg' => $n('sodium_mg'),
            'fiber' => $n('fiber'),
        ];
    }

    /** @return array<string, mixed> */
    private static function schema(): array
    {
        $num = ['type' => ['number', 'null']];
        $str = ['type' => ['string', 'null']];
        $props = [
            'readable' => ['type' => 'boolean'],
            'problem' => $str,
            'name' => $str,
            'brand' => $str,
            'basis_qty' => $num,
            'basis_unit' => ['type' => 'string', 'enum' => ['g', 'ml']],
            'serving_qty' => $num,
            'serving_label' => $str,
            'kcal' => $num,
            'carbs' => $num,
            'protein' => $num,
            'fat' => $num,
            'sodium_mg' => $num,
            'fiber' => $num,
        ];

        return ['type' => 'object', 'properties' => $props, 'required' => array_keys($props), 'additionalProperties' => false];
    }
}
