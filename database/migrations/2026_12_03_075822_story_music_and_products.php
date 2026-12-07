<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        if (!Schema::hasTable('stories')) return;
        Schema::table('stories', function (Blueprint $t) {
            if (!Schema::hasColumn('stories', 'sound_id'))    $t->unsignedBigInteger('sound_id')->nullable();   // music on the story
            if (!Schema::hasColumn('stories', 'product_ids')) $t->json('product_ids')->nullable();              // tagged products (max 3)
        });
    }

    public function down(): void
    {
        if (!Schema::hasTable('stories')) return;
        Schema::table('stories', function (Blueprint $t) {
            if (Schema::hasColumn('stories', 'sound_id'))    $t->dropColumn('sound_id');
            if (Schema::hasColumn('stories', 'product_ids')) $t->dropColumn('product_ids');
        });
    }
};
