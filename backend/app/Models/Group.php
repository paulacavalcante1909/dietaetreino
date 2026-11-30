<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** Grupo/desafio: placar por treinos registrados (máx. 1 por dia, com foto) no período. */
class Group extends Model
{
    protected $fillable = ['name', 'emoji', 'description', 'starts_on', 'ends_on', 'min_minutes'];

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

    /** Aceita treinos hoje? (dentro do período) */
    public function active(?string $today = null): bool
    {
        $today ??= now()->toDateString();

        return $this->starts_on->toDateString() <= $today && (! $this->ends_on || $this->ends_on->toDateString() >= $today);
    }
}
