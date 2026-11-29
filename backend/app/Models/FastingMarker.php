<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** "Parei de comer às…" (start) ou "quebrei o jejum às…" (break), para o que não foi registrado como refeição. */
class FastingMarker extends Model
{
    protected $fillable = ['at', 'kind'];

    protected $hidden = ['user_id', 'created_at', 'updated_at'];

    protected function casts(): array
    {
        return ['at' => 'datetime'];
    }
}
