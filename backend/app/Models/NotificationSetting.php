<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** Preferências de lembretes (uma linha por pessoa). */
class NotificationSetting extends Model
{
    public const DEFAULT_WATER_TIMES = ['10:00', '13:00', '16:00', '19:00'];

    protected $fillable = [
        'meals', 'meals_lead', 'missed_meal', 'water', 'water_times', 'workout', 'workout_time', 'workout_lead',
        'workout_risk', 'weigh_in', 'weigh_day', 'weigh_time', 'night_summary', 'weekly_summary', 'fast_done', 'window_closing', 'group_activity', 'group_overtaken', 'group_posts', 'quiet_start', 'quiet_end', 'daily_limit', 'timezone',
    ];

    protected $hidden = ['id', 'user_id', 'created_at', 'updated_at'];

    protected function casts(): array
    {
        return [
            'meals' => 'boolean', 'missed_meal' => 'boolean', 'water' => 'boolean', 'workout' => 'boolean',
            'workout_risk' => 'boolean', 'weigh_in' => 'boolean', 'night_summary' => 'boolean', 'weekly_summary' => 'boolean',
            'fast_done' => 'boolean', 'window_closing' => 'boolean',
            'group_activity' => 'boolean', 'group_overtaken' => 'boolean', 'group_posts' => 'boolean',
            'water_times' => 'array', 'meals_lead' => 'integer', 'workout_lead' => 'integer',
            'weigh_day' => 'integer', 'daily_limit' => 'integer',
        ];
    }

    /** Preferências da pessoa (cria com os padrões se ainda não existirem). */
    public static function for(User $user): self
    {
        $settings = self::where('user_id', $user->id)->first();
        if (! $settings) {
            $settings = new self(['water_times' => self::DEFAULT_WATER_TIMES]);
            $settings->user_id = $user->id;
            $settings->save();
            $settings->refresh();
        }

        return $settings;
    }
}
