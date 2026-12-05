<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Percurso do GPS de um treino feito (só o dono vê a linha completa). */
class WorkoutRoute extends Model
{
    protected $fillable = ['polyline', 'preview', 'distance_m', 'moving_seconds', 'splits'];

    protected $hidden = ['id', 'workout_session_id', 'created_at', 'updated_at'];

    public function session(): BelongsTo
    {
        return $this->belongsTo(WorkoutSession::class, 'workout_session_id');
    }

    protected function casts(): array
    {
        return ['distance_m' => 'integer', 'moving_seconds' => 'integer', 'splits' => 'array'];
    }
}
