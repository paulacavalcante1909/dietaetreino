<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /** Objetivo da pessoa (perder / manter / ganhar peso); none = só quer se organizar; nulo = ainda não respondeu */
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->string('objective', 12)->nullable()->after('weekly_workout_goal');
        });

        // Quem já tem meta de peso ativa: o objetivo vem da direção dela
        $goals = DB::table('weight_goals')->whereNull('achieved_at')->orderBy('id')->get(['user_id', 'start_kg', 'target_kg']);
        foreach ($goals->keyBy('user_id') as $g) {
            DB::table('users')->where('id', $g->user_id)->update(['objective' => $g->target_kg < $g->start_kg ? 'lose' : 'gain']);
        }
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn('objective');
        });
    }
};
