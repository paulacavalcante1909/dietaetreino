<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Grupos (parte social): desafios entre amigos com placar por treinos registrados
 * (máximo 1 ponto por dia, foto obrigatória), mural com reações e comentários.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('groups', function (Blueprint $table) {
            $table->id();
            $table->foreignId('owner_id')->constrained('users')->cascadeOnDelete();
            $table->string('name', 60);
            $table->string('emoji', 16)->default('💪');
            $table->string('description', 200)->nullable();
            $table->char('code', 6)->unique(); // convite: /g/CODIGO
            $table->date('starts_on');
            $table->date('ends_on')->nullable(); // nulo = sem fim (placar por mês)
            $table->unsignedSmallInteger('min_minutes')->default(0);
            $table->timestamps();
        });

        Schema::create('group_members', function (Blueprint $table) {
            $table->id();
            $table->foreignId('group_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('role', 8)->default('member'); // owner | member
            $table->timestamps();
            $table->unique(['group_id', 'user_id']);
        });

        // Treino compartilhado num grupo (some junto com o treino)
        Schema::create('group_posts', function (Blueprint $table) {
            $table->id();
            $table->foreignId('group_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('session_id')->constrained('workout_sessions')->cascadeOnDelete();
            $table->timestamps();
            $table->unique(['group_id', 'session_id']);
            $table->index(['group_id', 'created_at']);
        });

        Schema::create('group_reactions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('post_id')->constrained('group_posts')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('emoji', 8);
            $table->timestamps();
            $table->unique(['post_id', 'user_id', 'emoji']);
        });

        Schema::create('group_comments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('post_id')->constrained('group_posts')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('body', 500);
            $table->timestamps();
        });

        Schema::create('group_reports', function (Blueprint $table) {
            $table->id();
            $table->foreignId('group_id')->constrained()->cascadeOnDelete();
            $table->foreignId('reporter_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('post_id')->nullable()->constrained('group_posts')->cascadeOnDelete();
            $table->foreignId('comment_id')->nullable()->constrained('group_comments')->cascadeOnDelete();
            $table->string('reason', 200)->nullable();
            $table->timestamps();
        });

        Schema::table('notification_settings', function (Blueprint $table) {
            $table->boolean('group_activity')->default(true)->after('window_closing'); // reação/comentário no meu treino
            $table->boolean('group_overtaken')->default(true)->after('group_activity'); // passaram você no placar
            $table->boolean('group_posts')->default(false)->after('group_overtaken'); // cada treino novo no grupo
        });
    }

    public function down(): void
    {
        Schema::table('notification_settings', fn (Blueprint $table) => $table->dropColumn(['group_activity', 'group_overtaken', 'group_posts']));
        foreach (['group_reports', 'group_comments', 'group_reactions', 'group_posts', 'group_members', 'groups'] as $t) {
            Schema::dropIfExists($t);
        }
    }
};
