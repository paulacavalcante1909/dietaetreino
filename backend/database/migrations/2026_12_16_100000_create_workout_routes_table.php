<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Percurso gravado pelo GPS (corrida, pedal, caminhada), ligado ao treino feito.
     * A linha vai compactada (polyline do Google, 5 casas): a completa para o mapa e uma simplificada para listas e stories.
     */
    public function up(): void
    {
        Schema::create('workout_routes', function (Blueprint $table) {
            $table->id();
            $table->foreignId('workout_session_id')->unique()->constrained()->cascadeOnDelete();
            $table->longText('polyline');
            $table->text('preview');
            $table->unsignedInteger('distance_m');
            $table->unsignedInteger('moving_seconds');
            $table->json('splits'); // segundos de cada km completo
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('workout_routes');
    }
};
