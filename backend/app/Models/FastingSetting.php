<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** Preferências do jejum (uma linha por pessoa). */
class FastingSetting extends Model
{
    public const PLANS = ['12:12', '14:10', '16:8', '18:6', '20:4'];

    protected $fillable = ['enabled', 'plan', 'window_start'];

    protected $hidden = ['id', 'user_id', 'created_at', 'updated_at'];

    protected function casts(): array
    {
        return ['enabled' => 'boolean', 'accepted_at' => 'datetime'];
    }

    public static function for(User $user): self
    {
        $s = self::where('user_id', $user->id)->first();
        if (! $s) {
            $s = new self;
            $s->user_id = $user->id;
            $s->save();
            $s->refresh();
        }

        return $s;
    }

    public function fastHours(): int
    {
        return (int) explode(':', $this->plan)[0];
    }

    public function windowHours(): int
    {
        return (int) explode(':', $this->plan)[1];
    }
}
