<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Tamanho da porção de uma refeição completa: em g ou ml (ex.: vitamina = 300 ml).
 * serving_size nulo = soma dos ingredientes dividida pelo rendimento.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('recipes', function (Blueprint $table) {
            $table->decimal('serving_size', 8, 2)->nullable()->after('servings');
            $table->string('serving_unit', 2)->default('g')->after('serving_size');
        });
    }

    public function down(): void
    {
        Schema::table('recipes', function (Blueprint $table) {
            $table->dropColumn(['serving_size', 'serving_unit']);
        });
    }
};
