<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Lembretes (Web Push): aparelhos inscritos, preferências e o que já foi enviado. */
return new class extends Migration
{
    public function up(): void
    {
        // Um aparelho/navegador por linha; removido quando o serviço de push diz que expirou
        Schema::create('push_subscriptions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->text('endpoint');
            $table->char('endpoint_hash', 64)->unique();
            $table->string('p256dh', 255);
            $table->string('auth', 255);
            $table->string('user_agent', 255)->nullable();
            $table->timestamp('last_used_at')->nullable();
            $table->timestamps();
        });

        // Preferências: uma linha por pessoa (criada com os padrões na primeira leitura)
        Schema::create('notification_settings', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->unique()->constrained()->cascadeOnDelete();
            $table->boolean('meals')->default(true);
            $table->unsignedTinyInteger('meals_lead')->default(10);
            $table->boolean('missed_meal')->default(true);
            $table->boolean('water')->default(true);
            $table->json('water_times');
            $table->boolean('workout')->default(false);
            $table->string('workout_time', 5)->nullable();
            $table->unsignedTinyInteger('workout_lead')->default(10);
            $table->boolean('workout_risk')->default(true);
            $table->boolean('weigh_in')->default(true);
            $table->unsignedTinyInteger('weigh_day')->default(1); // 0 = domingo … 6 = sábado
            $table->string('weigh_time', 5)->default('08:00');
            $table->boolean('night_summary')->default(false);
            $table->string('quiet_start', 5)->default('22:00');
            $table->string('quiet_end', 5)->default('07:00');
            $table->unsignedTinyInteger('daily_limit')->default(6);
            $table->string('timezone', 64)->default('America/Sao_Paulo');
            $table->timestamps();
        });

        // Evita mandar o mesmo lembrete duas vezes e conta o limite do dia
        Schema::create('notifications_sent', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('type', 32);
            $table->string('key', 80);
            $table->date('date');
            $table->timestamp('sent_at');
            $table->unique(['user_id', 'key']);
            $table->index(['user_id', 'date']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('notifications_sent');
        Schema::dropIfExists('notification_settings');
        Schema::dropIfExists('push_subscriptions');
    }
};
