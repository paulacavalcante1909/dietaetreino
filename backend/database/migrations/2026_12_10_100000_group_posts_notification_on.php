<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/** "Alguém do grupo treinou" passa a vir ligado (para todos, inclusive quem já tinha preferências salvas). */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('notification_settings', fn (Blueprint $table) => $table->boolean('group_posts')->default(true)->change());
        DB::table('notification_settings')->update(['group_posts' => true]);
    }

    public function down(): void
    {
        Schema::table('notification_settings', fn (Blueprint $table) => $table->boolean('group_posts')->default(false)->change());
    }
};
