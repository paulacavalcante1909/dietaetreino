<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class GroupReaction extends Model
{
    public const EMOJIS = ['💪', '🔥', '👏'];

    protected $fillable = ['emoji'];
}
