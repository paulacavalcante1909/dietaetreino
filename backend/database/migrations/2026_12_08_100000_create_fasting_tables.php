<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Jejum intermitente. O jejum é calculado pelos horários em que a pessoa comeu:
 * cada registro de refeição feito no dia conta, e os "marcadores" cobrem o que não foi registrado
 * ("parei de comer às 21h", "quebrei o jejum às 9h").
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('fasting_settings', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->unique()->constrained()->cascadeOnDelete();
            $table->boolean('enabled')->default(false);
            $table->string('plan', 5)->default('16:8'); // horas de jejum : horas de janela
            $table->string('window_start', 5)->default('12:00');
            $table->timestamp('accepted_at')->nullable(); // aviso de segurança aceito
            $table->timestamps();
        });

        Schema::create('fasting_markers', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->dateTime('at');
            $table->string('kind', 8); // start = parei de comer · break = quebrei o jejum
            $table->timestamps();
            $table->index(['user_id', 'at']);
        });

        Schema::table('notification_settings', function (Blueprint $table) {
            $table->boolean('fast_done')->default(true)->after('night_summary');
            $table->boolean('window_closing')->default(true)->after('fast_done');
        });
    }

    public function down(): void
    {
        Schema::table('notification_settings', fn (Blueprint $table) => $table->dropColumn(['fast_done', 'window_closing']));
        Schema::dropIfExists('fasting_markers');
        Schema::dropIfExists('fasting_settings');
    }
};
