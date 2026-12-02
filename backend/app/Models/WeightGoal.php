<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** Meta de peso com data: a mais recente da pessoa é a ativa. */
class WeightGoal extends Model
{
    protected $fillable = ['start_kg', 'target_kg', 'start_date', 'target_date', 'achieved_at'];

    protected $hidden = ['user_id', 'updated_at'];

    protected function casts(): array
    {
        return ['start_kg' => 'float', 'target_kg' => 'float', 'start_date' => 'date:Y-m-d', 'target_date' => 'date:Y-m-d', 'achieved_at' => 'datetime'];
    }

    /** -1 = perder, +1 = ganhar */
    public function direction(): int
    {
        return $this->target_kg < $this->start_kg ? -1 : 1;
    }
}
