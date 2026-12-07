<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        if (Schema::hasTable('stories') && !Schema::hasColumn('stories', 'overlays')) {
            Schema::table('stories', fn (Blueprint $t) => $t->json('overlays')->nullable());      
        }
        if (Schema::hasTable('messages') && !Schema::hasColumn('messages', 'waveform')) {
            Schema::table('messages', fn (Blueprint $t) => $t->text('waveform')->nullable());     
        }
        if (Schema::hasTable('room_messages') && !Schema::hasColumn('room_messages', 'waveform')) {
            Schema::table('room_messages', fn (Blueprint $t) => $t->text('waveform')->nullable());
        }
    }

    public function down(): void
    {
        foreach (['stories' => 'overlays', 'messages' => 'waveform', 'room_messages' => 'waveform'] as $tbl => $col) {
            if (Schema::hasTable($tbl) && Schema::hasColumn($tbl, $col)) Schema::table($tbl, fn (Blueprint $t) => $t->dropColumn($col));
        }
    }
};
