<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('conversation_user', function (Blueprint $t) {
            if (!Schema::hasColumn('conversation_user', 'bubble_style')) {
                $t->string('bubble_style', 24)->nullable();
            }
        });
    }

    public function down(): void
    {
        Schema::table('conversation_user', function (Blueprint $t) {
            if (Schema::hasColumn('conversation_user', 'bubble_style')) $t->dropColumn('bubble_style');
        });
    }
};
