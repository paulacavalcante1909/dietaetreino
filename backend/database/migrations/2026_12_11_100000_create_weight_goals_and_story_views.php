<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Meta de peso com data (perder ou ganhar) e "quem viu" dos stories dos grupos. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('weight_goals', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->decimal('start_kg', 5, 1);
            $table->decimal('target_kg', 5, 1);
            $table->date('start_date');
            $table->date('target_date');
            $table->timestamp('achieved_at')->nullable();
            $table->timestamps();
            $table->index(['user_id', 'id']);
        });

        Schema::create('story_views', function (Blueprint $table) {
            $table->id();
            $table->foreignId('session_id')->constrained('workout_sessions')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete(); // quem viu
            $table->timestamps();
            $table->unique(['session_id', 'user_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('story_views');
        Schema::dropIfExists('weight_goals');
    }
};
