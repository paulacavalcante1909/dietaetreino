<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Str;

class Food extends Model
{
    use SoftDeletes;

    protected $table = 'foods';

    protected $fillable = [
        'user_id', 'source', 'external_id', 'ean', 'name', 'display_name', 'brand', 'category',
        'base_qty', 'base_unit', 'kcal', 'carbs', 'protein', 'fat', 'sodium', 'fiber',
    ];

    protected $hidden = ['search_name', 'external_id', 'created_at', 'updated_at', 'deleted_at'];

    protected function casts(): array
    {
        return [
            'base_qty' => 'float', 'kcal' => 'float', 'carbs' => 'float', 'protein' => 'float',
            'fat' => 'float', 'sodium' => 'float', 'fiber' => 'float',
        ];
    }

    protected static function booted(): void
    {
        static::saving(function (Food $food) {
            $food->search_name = self::normalize(trim($food->name.' '.$food->display_name.' '.$food->brand));
        });
    }

    public static function normalize(string $s): string
    {
        return Str::of($s)->ascii()->lower()->replaceMatches('/[^a-z0-9 ]+/', ' ')->squish()->toString();
    }

    /** Nome para exibir: amigável quando existir. */
    public function label(): string
    {
        return $this->display_name ?: $this->name;
    }

    /**
     * Nome amigável a partir do padrão técnico da TACO
     * ("Ovo, de galinha, inteiro, cozido/10minutos" → "Ovo inteiro cozido").
     */
    public static function friendly(string $name): string
    {
        $n = preg_replace('#\s*/\s*\d+\s*minutos?#iu', '', $name);
        $parts = array_values(array_filter(array_map('trim', explode(',', $n)), fn ($p) => $p !== ''));
        $first = $parts[0] ?? $n;
        $rest = array_slice($parts, 1);

        // Termos que só atrapalham a leitura
        $rest = array_values(array_filter($rest, fn ($p) => ! in_array(mb_strtolower($p), ['de galinha', 'de vaca', 'bovina'], true)));
        if ($first === 'Carne' && str_contains(mb_strtolower($n), 'bovina')) {
            $first = 'Carne bovina,';
        }
        if ($first === 'Arroz') {
            $rest = array_map(fn ($p) => mb_strtolower($p) === 'tipo 1' ? 'branco' : $p, $rest);
        }
        if ($first === 'Pão' && ($rest[0] ?? '') === 'trigo') {
            array_shift($rest);
            if (($rest[0] ?? '') === 'forma') {
                $rest[0] = 'de forma';
            }
        }

        $out = trim($first.' '.implode(' ', $rest));

        return rtrim(preg_replace('/\s+/', ' ', str_replace(', ', ' ', $out)), ', ');
    }

    public function portions(): HasMany
    {
        return $this->hasMany(FoodPortion::class);
    }

    /** Alimentos que a usuária pode ver: globais + os dela. */
    public function scopeVisibleTo(Builder $q, User $user): Builder
    {
        return $q->where(fn ($w) => $w->whereNull('user_id')->orWhere('user_id', $user->id));
    }

    /**
     * Ficha do alimento como o app usa (com porções e se é favorito).
     *
     * @return array<string, mixed>
     */
    public function detailFor(User $user): array
    {
        $this->loadMissing('portions');

        return [
            ...$this->toArray(),
            'is_mine' => $this->isOwnedBy($user),
            'is_favorite' => $user->favorites()->where('food_id', $this->id)->exists(),
        ];
    }

    public function isOwnedBy(User $user): bool
    {
        return $this->user_id === $user->id;
    }

    /** Calcula os nutrientes para uma quantidade em base_unit. */
    public function nutrientsFor(float $amount): array
    {
        $f = $this->base_qty > 0 ? $amount / $this->base_qty : 0;

        return [
            'kcal' => round($this->kcal * $f, 1),
            'carbs' => round($this->carbs * $f, 1),
            'protein' => round($this->protein * $f, 1),
            'fat' => round($this->fat * $f, 1),
            'sodium' => round($this->sodium * $f, 1),
            'fiber' => round(($this->fiber ?? 0) * $f, 1),
        ];
    }
}
