<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** Grupo/desafio: placar por treinos registrados com foto no período (1 ponto por dia ou cada treino, conforme a regra). */
class Group extends Model
{
    public const SCORING = ['day', 'workout'];

    protected $fillable = ['name', 'emoji', 'description', 'starts_on', 'ends_on', 'min_minutes', 'scoring'];

    protected $hidden = ['updated_at'];

    protected function casts(): array
    {
        return ['starts_on' => 'date:Y-m-d', 'ends_on' => 'date:Y-m-d', 'min_minutes' => 'integer'];
    }

    protected static function booted(): void
    {
        static::creating(function (Group $g) {
            // Código de convite sem letras confusas (0/O, 1/I)
            do {
                $g->code = collect(range(1, 6))->map(fn () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[random_int(0, 31)])->implode('');
            } while (self::where('code', $g->code)->exists());
        });
    }

    public function owner(): BelongsTo
    {
        return $this->belongsTo(User::class, 'owner_id');
    }

    public function members(): HasMany
    {
        return $this->hasMany(GroupMember::class);
    }

    public function posts(): HasMany
    {
        return $this->hasMany(GroupPost::class);
    }

    public function memberOf(User $user): ?GroupMember
    {
        return $this->members()->where('user_id', $user->id)->first();
    }

    /** upcoming = ainda não começou · active = em andamento · ended = acabou */
    public function status(?string $today = null): string
    {
        $today ??= now()->toDateString();
        if ($this->starts_on->toDateString() > $today) {
            return 'upcoming';
        }

        return $this->ends_on && $this->ends_on->toDateString() < $today ? 'ended' : 'active';
    }

    /** Aceita treinos hoje? (dentro do período) */
    public function active(?string $today = null): bool
    {
        $today ??= now()->toDateString();

        return $this->starts_on->toDateString() <= $today && (! $this->ends_on || $this->ends_on->toDateString() >= $today);
    }
}
