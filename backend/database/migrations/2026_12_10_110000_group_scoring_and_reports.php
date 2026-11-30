<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Regra de pontos escolhida pela dona do grupo e denúncias resolvidas (ignoradas). */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('groups', function (Blueprint $table) {
            $table->string('scoring', 8)->default('day')->after('ends_on'); // day = 1 ponto por dia · workout = cada treino conta
        });
        Schema::table('group_reports', function (Blueprint $table) {
            $table->timestamp('resolved_at')->nullable()->after('reason');
        });
    }

    public function down(): void
    {
        Schema::table('groups', fn (Blueprint $table) => $table->dropColumn('scoring'));
        Schema::table('group_reports', fn (Blueprint $table) => $table->dropColumn('resolved_at'));
    }
};
