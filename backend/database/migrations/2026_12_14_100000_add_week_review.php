<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Gasto real ÷ gasto da fórmula, aceito pela pessoa (nulo = só a fórmula)
        Schema::table('users', function (Blueprint $table) {
            $table->decimal('energy_factor', 4, 3)->nullable()->after('modules');
        });
        Schema::table('notification_settings', function (Blueprint $table) {
            $table->boolean('weekly_summary')->default(true)->after('night_summary');
        });
        // Dicas dispensadas (cada tipo descansa por um tempo)
        Schema::create('insight_dismissals', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('type', 30);
            $table->date('dismissed_on');
            $table->unique(['user_id', 'type']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('insight_dismissals');
        Schema::table('notification_settings', fn (Blueprint $table) => $table->dropColumn('weekly_summary'));
        Schema::table('users', fn (Blueprint $table) => $table->dropColumn('energy_factor'));
    }
};
