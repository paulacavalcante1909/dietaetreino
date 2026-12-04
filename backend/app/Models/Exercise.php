<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;

class Exercise extends Model
{
    public const GROUPS = [
        'cardio' => 'Cardio', // primeiro nas categorias da lista de exercícios
        'peito' => 'Peito', 'costas' => 'Costas', 'ombros' => 'Ombros', 'biceps' => 'Bíceps',
        'triceps' => 'Tríceps', 'quadriceps' => 'Quadríceps', 'posterior' => 'Posterior de coxa',
        'gluteos' => 'Glúteos', 'adutores' => 'Adutores', 'panturrilha' => 'Panturrilha',
        'abdomen' => 'Abdômen', 'lombar' => 'Lombar', 'trapezio' => 'Trapézio',
        'antebraco' => 'Antebraço',
    ];

    protected $fillable = ['source_id', 'name', 'muscle_group', 'image'];

    protected $hidden = ['search_name', 'source_id', 'created_at', 'updated_at'];

    protected static function booted(): void
    {
        static::saving(fn (Exercise $e) => $e->search_name = Food::normalize($e->name));
    }

    /** Exercício da pessoa com este nome (reaproveita se já criou um igual) */
    public static function ownOrCreate(User $user, string $name, string $group): self
    {
        $found = self::where('user_id', $user->id)->where('search_name', Food::normalize($name))->first();
        if ($found) {
            return $found;
        }
        $exercise = new self(['name' => trim($name), 'muscle_group' => $group]);
        $exercise->user_id = $user->id;
        $exercise->save();

        return $exercise;
    }

    public function scopeVisibleTo(Builder $q, User $user): Builder
    {
        return $q->where(fn ($w) => $w->whereNull('user_id')->orWhere('user_id', $user->id));
    }
}
