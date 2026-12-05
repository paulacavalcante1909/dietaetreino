<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/** Aparelhos do app nativo (Android, pelo Firebase) ficam na mesma tabela dos navegadores (Web Push). */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('push_subscriptions', function (Blueprint $table) {
            $table->string('kind', 10)->default('web')->after('user_id'); // web | fcm
            $table->string('p256dh', 255)->nullable()->change();
            $table->string('auth', 255)->nullable()->change();
        });
    }

    public function down(): void
    {
        DB::table('push_subscriptions')->where('kind', 'fcm')->delete();
        Schema::table('push_subscriptions', function (Blueprint $table) {
            $table->dropColumn('kind');
            $table->string('p256dh', 255)->nullable(false)->change();
            $table->string('auth', 255)->nullable(false)->change();
        });
    }
};
