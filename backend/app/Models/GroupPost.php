<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** Treino compartilhado num grupo. */
class GroupPost extends Model
{
    protected $fillable = [];

    public function group(): BelongsTo
    {
        return $this->belongsTo(Group::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function session(): BelongsTo
    {
        return $this->belongsTo(WorkoutSession::class, 'session_id');
    }

    public function reactions(): HasMany
    {
        return $this->hasMany(GroupReaction::class, 'post_id');
    }

    public function comments(): HasMany
    {
        return $this->hasMany(GroupComment::class, 'post_id');
    }
}
