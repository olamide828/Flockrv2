<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('users', function (Blueprint $t) {
            if (!Schema::hasColumn('users', 'birth_month')) $t->unsignedTinyInteger('birth_month')->nullable();
            if (!Schema::hasColumn('users', 'birth_day')) $t->unsignedTinyInteger('birth_day')->nullable();
            if (!Schema::hasColumn('users', 'birth_year')) $t->unsignedSmallInteger('birth_year')->nullable();
            if (!Schema::hasColumn('users', 'birthday_public')) $t->boolean('birthday_public')->default(true);
            if (!Schema::hasColumn('users', 'birthday_greeted_year')) $t->unsignedSmallInteger('birthday_greeted_year')->nullable();
            if (!Schema::hasColumn('users', 'birthday_prompt_seen_at')) $t->timestamp('birthday_prompt_seen_at')->nullable();
        });
        
        try { Schema::table('users', fn (Blueprint $t) => $t->index(['birth_month', 'birth_day'], 'users_birthday_idx')); } catch (\Throwable) {}
    }

    public function down(): void
    {
        try { Schema::table('users', fn (Blueprint $t) => $t->dropIndex('users_birthday_idx')); } catch (\Throwable) {}
        Schema::table('users', fn (Blueprint $t) => $t->dropColumn(['birth_month', 'birth_day', 'birth_year', 'birthday_public', 'birthday_greeted_year', 'birthday_prompt_seen_at']));
    }
};
