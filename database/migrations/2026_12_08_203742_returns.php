<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('disputes', function (Blueprint $t) {
            if (!Schema::hasColumn('disputes', 'type')) $t->string('type', 20)->default('dispute');          // dispute | return
            if (!Schema::hasColumn('disputes', 'return_reason')) $t->string('return_reason', 30)->nullable(); // size | damaged | wrong_item | defective | changed_mind
            if (!Schema::hasColumn('disputes', 'return_status')) $t->string('return_status', 30)->nullable(); // awaiting_seller | approved | in_transit | received | escalated | cancelled | expired | refunded
            if (!Schema::hasColumn('disputes', 'seller_deadline_at')) $t->timestamp('seller_deadline_at')->nullable();
            if (!Schema::hasColumn('disputes', 'ship_back_deadline_at')) $t->timestamp('ship_back_deadline_at')->nullable();
            if (!Schema::hasColumn('disputes', 'return_tracking')) $t->string('return_tracking', 120)->nullable();
            if (!Schema::hasColumn('disputes', 'shipping_by')) $t->string('shipping_by', 10)->nullable();    // seller | buyer
            if (!Schema::hasColumn('disputes', 'refund_amount')) $t->decimal('refund_amount', 12, 2)->nullable();
            if (!Schema::hasColumn('disputes', 'seller_note')) $t->text('seller_note')->nullable();
        });

        Schema::table('orders', function (Blueprint $t) {
            if (!Schema::hasColumn('orders', 'escrow_paused_at')) $t->timestamp('escrow_paused_at')->nullable();
            if (!Schema::hasColumn('orders', 'delivered_at_original')) $t->timestamp('delivered_at_original')->nullable();
            if (!Schema::hasColumn('orders', 'confirmed_at')) $t->timestamp('confirmed_at')->nullable();
            if (!Schema::hasColumn('orders', 'confirmed_ip')) $t->string('confirmed_ip', 64)->nullable();
            if (!Schema::hasColumn('orders', 'confirmed_via_modal')) $t->boolean('confirmed_via_modal')->default(false);
            if (!Schema::hasColumn('orders', 'safety_net_until')) $t->timestamp('safety_net_until')->nullable();
            if (!Schema::hasColumn('orders', 'refund_amount')) $t->decimal('refund_amount', 12, 2)->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('disputes', fn (Blueprint $t) => $t->dropColumn(['type', 'return_reason', 'return_status', 'seller_deadline_at', 'ship_back_deadline_at', 'return_tracking', 'shipping_by', 'refund_amount', 'seller_note']));
        Schema::table('orders', fn (Blueprint $t) => $t->dropColumn(['escrow_paused_at', 'delivered_at_original', 'confirmed_at', 'confirmed_ip', 'confirmed_via_modal', 'safety_net_until', 'refund_amount']));
    }
};
