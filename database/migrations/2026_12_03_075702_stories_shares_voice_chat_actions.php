<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
   
        if (!Schema::hasTable('stories')) {
            Schema::create('stories', function (Blueprint $t) {
                $t->id();
                $t->foreignId('user_id')->constrained()->cascadeOnDelete();
                $t->string('kind', 16);                       
                $t->string('media_path')->nullable();         
                $t->string('media_type', 8)->nullable();      // image | video
                $t->text('caption')->nullable();
                $t->string('bg_color', 24)->nullable();       // text stories + the colour of the ring
                $t->unsignedBigInteger('ref_id')->nullable(); // shared Flockr video id or community post id
                $t->unsignedInteger('views_count')->default(0);
                $t->timestamp('expires_at')->index();
                $t->timestamps();
                $t->index(['user_id', 'expires_at']);
            });
        }
        if (!Schema::hasTable('story_views')) {
            Schema::create('story_views', function (Blueprint $t) {
                $t->id();
                $t->foreignId('story_id')->constrained()->cascadeOnDelete();
                $t->foreignId('viewer_id')->constrained('users')->cascadeOnDelete();
                $t->timestamp('created_at')->useCurrent();
                $t->unique(['story_id', 'viewer_id']);
            });
        }

        // ── Shares (feeds the "shares" count and the feed's viral signal) ─────
        if (!Schema::hasTable('shares')) {
            Schema::create('shares', function (Blueprint $t) {
                $t->id();
                $t->foreignId('user_id')->constrained()->cascadeOnDelete();
                $t->string('shareable_type', 16);             // video | post
                $t->unsignedBigInteger('shareable_id');
                $t->string('target', 12);                     // chat | story | external
                $t->unsignedBigInteger('target_user_id')->nullable();
                $t->timestamp('created_at')->useCurrent();
                $t->index(['shareable_type', 'shareable_id']);
                $t->index(['user_id', 'created_at']);
            });
        }
        if (Schema::hasTable('posts') && !Schema::hasColumn('posts', 'shares_count')) {
            Schema::table('posts', fn (Blueprint $t) => $t->unsignedInteger('shares_count')->default(0));
        }
        if (Schema::hasTable('videos') && !Schema::hasColumn('videos', 'shares_count')) {
            Schema::table('videos', fn (Blueprint $t) => $t->unsignedInteger('shares_count')->default(0));
        }

        // ── Chat: shared posts + voice notes ─────────────────────────────────
        Schema::table('messages', function (Blueprint $t) {
            if (!Schema::hasColumn('messages', 'shared_type')) $t->string('shared_type', 16)->nullable();
            if (!Schema::hasColumn('messages', 'shared_id'))   $t->unsignedBigInteger('shared_id')->nullable();
            if (!Schema::hasColumn('messages', 'audio_duration')) $t->unsignedSmallInteger('audio_duration')->nullable();
        });
        if (Schema::hasTable('room_messages') && !Schema::hasColumn('room_messages', 'audio_duration')) {
            Schema::table('room_messages', fn (Blueprint $t) => $t->unsignedSmallInteger('audio_duration')->nullable());
        }

        // ── Chat list: archive / delete (hide) per person ────────────────────
        Schema::table('conversation_user', function (Blueprint $t) {
            if (!Schema::hasColumn('conversation_user', 'archived_at')) $t->timestamp('archived_at')->nullable();
            if (!Schema::hasColumn('conversation_user', 'cleared_at'))  $t->timestamp('cleared_at')->nullable();   // "delete chat": hides everything up to here for me only
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('story_views');
        Schema::dropIfExists('stories');
        Schema::dropIfExists('shares');
        foreach (['shared_type', 'shared_id', 'audio_duration'] as $c) if (Schema::hasColumn('messages', $c)) Schema::table('messages', fn (Blueprint $t) => $t->dropColumn($c));
        foreach (['archived_at', 'cleared_at'] as $c) if (Schema::hasColumn('conversation_user', $c)) Schema::table('conversation_user', fn (Blueprint $t) => $t->dropColumn($c));
    }
};
