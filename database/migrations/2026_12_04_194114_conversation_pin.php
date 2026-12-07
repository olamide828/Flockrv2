<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        if (Schema::hasTable('conversation_user') && !Schema::hasColumn('conversation_user', 'pinned_at')) {
            Schema::table('conversation_user', fn (Blueprint $t) => $t->timestamp('pinned_at')->nullable());   // pinned chats stay at the top of MY inbox
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('conversation_user', 'pinned_at')) {
            Schema::table('conversation_user', fn (Blueprint $t) => $t->dropColumn('pinned_at'));
        }
    }
};
