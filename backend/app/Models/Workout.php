<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Workout extends Model
{
    protected $fillable = ['name', 'position'];

    protected $hidden = ['user_id', 'created_at'];

    /** Nome na ficha pela posição: "Treino A - Peito" (ou só "Treino A") */
    public static function nameFor(int $position, ?string $title): string
    {
        $letter = $position < 26 ? chr(65 + $position) : (string) ($position + 1);

        return mb_substr("Treino {$letter}".(filled($title) ? ' - '.trim($title) : ''), 0, 80);
    }

    public function items(): HasMany
    {
        return $this->hasMany(WorkoutItem::class)->orderBy('position')->orderBy('id');
    }
}
