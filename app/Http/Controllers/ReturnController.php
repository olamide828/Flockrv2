<?php

namespace App\Http\Controllers;

use App\Models\Dispute;
use App\Models\DisputeMessage;
use App\Models\Order;
use App\Models\User;
use App\Notifications\OrderStatusNotification;
use App\Services\RefundService;
use App\Services\ReturnService;
use App\Services\WalletService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

/**
 * Returns, built on the dispute system: a return IS a dispute with type='return'.
 * Flow: buyer asks → seller has 48h → accepts (buyer ships back, seller confirms → refund) or declines/ignores (Flockr decides).
 */
class ReturnController extends Controller
{
    public function __construct(private readonly ReturnService $returns) {}

    private function notify($user, Order $order, string $title, string $body): void
    {
        try { $user?->notify(new OrderStatusNotification($order, $title, $body)); } catch (\Throwable) {}
    }

    private function say(Dispute $d, int $userId, string $text): void
    {
        DisputeMessage::create(['dispute_id' => $d->id, 'user_id' => $userId, 'message' => $text]);
    }

    private function mineReturn(Dispute $d, string $as): ?JsonResponse
    {
        if ($d->getAttribute('type') !== 'return') return response()->json(['message' => 'This is not a return.'], 422);
        $ok = $as === 'buyer' ? $d->buyer_id === Auth::id() : $d->seller_id === Auth::id();
        return $ok ? null : response()->json(['message' => 'Unauthorized.'], 403);
    }

    /** GET /api/orders/{order}/return-info */
    public function info(Order $order): JsonResponse
    {
        abort_unless($order->buyer_id === Auth::id() || $order->seller_id === Auth::id(), 403);
        return response()->json($this->returns->eligibility($order));
    }

    /** POST /api/orders/{order}/returns (multipart: reason, description, photos[], video) */
    public function store(Request $request, Order $order): JsonResponse
    {
        if ($order->buyer_id !== Auth::id()) return response()->json(['message' => 'Unauthorized.'], 403);

        $el = $this->returns->eligibility($order);
        if (!$el['ok']) return response()->json(['message' => $el['reason'] ?? 'This order can\'t be returned.'], 422);

        $allowed = array_column($el['reasons'], 'code');
        $data = $request->validate([
            'reason'      => 'required|in:' . implode(',', $allowed),
            'description' => 'required|string|min:5|max:1000',
            'photos'      => 'nullable|array|max:4',
            'photos.*'    => 'image|mimes:jpg,jpeg,png,webp|max:5120',
            'video'       => 'nullable|file|mimes:mp4,mov,webm|max:20480',
        ]);
        $needsProof = (bool) config("returns.reasons.{$data['reason']}.proof");
        if ($needsProof && !$request->hasFile('photos') && !$request->hasFile('video')) {
            return response()->json(['message' => 'Please add a photo or video showing the problem.'], 422);
        }

        $disk = config('filesystems.default', 'public');
        $keys = [];
        foreach ((array) $request->file('photos', []) as $f) $keys[] = $f->store('returns/' . now()->format('Y/m'), $disk);
        if ($request->hasFile('video')) $keys[] = $request->file('video')->store('returns/videos/' . now()->format('Y/m'), $disk);

        $hours = (int) config('returns.seller_response_hours', 48);
        $label = config("returns.reasons.{$data['reason']}.label");

        $dispute = DB::transaction(function () use ($order, $data, $keys, $hours, $label) {
            $d = Dispute::create([
                'order_id' => $order->id, 'buyer_id' => $order->buyer_id, 'seller_id' => $order->seller_id,
                'reason' => 'Return: ' . $label, 'description' => $data['description'], 'status' => 'awaiting_seller',
            ]);
            $d->forceFill([
                'type' => 'return', 'return_reason' => $data['reason'], 'return_status' => 'awaiting_seller',
                'seller_deadline_at' => now()->addHours($hours),
                'shipping_by' => $this->returns->isFault($data['reason']) ? 'seller' : 'buyer',
            ])->save();
            DisputeMessage::create(['dispute_id' => $d->id, 'user_id' => $order->buyer_id, 'message' => $data['description'], 'attachments' => $keys ?: null]);
            $order->pauseEscrow();                        // seller's money timer stops
            $order->update(['status' => 'return_requested']);
            return $d;
        });

        $this->notify($order->seller, $order, 'Return requested', "The buyer asked to return order #{$order->reference} ({$label}). Please respond within {$hours} hours.");
        return response()->json(['message' => 'Return requested. The seller has ' . $hours . ' hours to respond.', 'dispute_id' => $dispute->id], 201);
    }

    /** POST /api/returns/{dispute}/cancel — buyer changes their mind before sending anything back. */
    public function cancel(Dispute $dispute): JsonResponse
    {
        if ($r = $this->mineReturn($dispute, 'buyer')) return $r;
        if (!in_array($dispute->getAttribute('return_status'), ['awaiting_seller', 'approved'], true)) {
            return response()->json(['message' => 'This return can\'t be cancelled any more.'], 422);
        }
        DB::transaction(function () use ($dispute) {
            $dispute->forceFill(['return_status' => 'cancelled', 'status' => 'closed', 'resolved_at' => now()])->save();
            $this->say($dispute, Auth::id(), '[Return cancelled by the buyer]');
            $dispute->order->resumeEscrow();
        });
        $this->notify($dispute->seller, $dispute->order, 'Return cancelled', "The buyer cancelled the return for order #{$dispute->order->reference}.");
        return response()->json(['message' => 'Return cancelled. Your order is back to normal.']);
    }

    /** POST /api/returns/{dispute}/accept  { note? } — seller agrees; buyer may now send it back. */
    public function accept(Request $request, Dispute $dispute): JsonResponse
    {
        if ($r = $this->mineReturn($dispute, 'seller')) return $r;
        if ($dispute->getAttribute('return_status') !== 'awaiting_seller') return response()->json(['message' => 'This return is not waiting for you.'], 422);
        $data = $request->validate(['note' => 'nullable|string|max:500']);
        $days = (int) config('returns.ship_back_days', 7);

        DB::transaction(function () use ($dispute, $data, $days) {
            $dispute->forceFill(['return_status' => 'approved', 'status' => 'awaiting_buyer', 'ship_back_deadline_at' => now()->addDays($days), 'seller_note' => $data['note'] ?? null])->save();
            $this->say($dispute, Auth::id(), '[Seller accepted the return] ' . ($data['note'] ?? 'Please send the item back and share the tracking details.'));
            $dispute->order->update(['status' => 'return_approved']);
        });
        $who = $dispute->getAttribute('shipping_by') === 'seller' ? 'The seller covers return delivery.' : 'You cover return delivery.';
        $this->notify($dispute->buyer, $dispute->order, 'Return approved', "Send the item back within {$days} days. {$who}");
        return response()->json(['message' => 'Return accepted. The buyer will send the item back.']);
    }

    /** POST /api/returns/{dispute}/reject  { note } — seller disagrees; Flockr decides. */
    public function reject(Request $request, Dispute $dispute): JsonResponse
    {
        if ($r = $this->mineReturn($dispute, 'seller')) return $r;
        if ($dispute->getAttribute('return_status') !== 'awaiting_seller') return response()->json(['message' => 'This return is not waiting for you.'], 422);
        $data = $request->validate(['note' => 'required|string|min:5|max:500']);
        $this->escalate($dispute, '[Seller declined the return] ' . $data['note'], Auth::id());
        return response()->json(['message' => 'Sent to Flockr. We\'ll review both sides and decide.']);
    }

    /** POST /api/returns/{dispute}/shipped  { tracking? } — buyer has sent it back. */
    public function shipped(Request $request, Dispute $dispute): JsonResponse
    {
        if ($r = $this->mineReturn($dispute, 'buyer')) return $r;
        if ($dispute->getAttribute('return_status') !== 'approved') return response()->json(['message' => 'The seller hasn\'t accepted this return yet.'], 422);
        $data = $request->validate(['tracking' => 'nullable|string|max:120']);
        $dispute->forceFill(['return_status' => 'in_transit', 'return_tracking' => $data['tracking'] ?? null])->save();
        $this->say($dispute, Auth::id(), '[Item sent back] ' . (!empty($data['tracking']) ? "Tracking: {$data['tracking']}" : 'No tracking added.'));
        $this->notify($dispute->seller, $dispute->order, 'Item on its way back', "The buyer sent back order #{$dispute->order->reference}. Confirm when it arrives to issue the refund.");
        return response()->json(['message' => 'Marked as sent. The seller will confirm when it arrives.']);
    }

    /** POST /api/returns/{dispute}/received — seller confirms it came back → buyer is refunded automatically. */
    public function received(Dispute $dispute, RefundService $refunds): JsonResponse
    {
        if ($r = $this->mineReturn($dispute, 'seller')) return $r;
        if (!in_array($dispute->getAttribute('return_status'), ['approved', 'in_transit'], true)) return response()->json(['message' => 'Nothing to confirm yet.'], 422);
        $order = $dispute->order;
        $amount = $this->returns->refundAmount($order, (string) $dispute->getAttribute('return_reason'));

        DB::transaction(function () use ($dispute, $order, $amount) {
            $order->update(['status' => 'refunded']);
            $order->settleRefund($amount, "Return #{$dispute->id} received by seller");
            $dispute->forceFill(['return_status' => 'refunded', 'status' => 'resolved_buyer', 'refund_amount' => $amount, 'resolved_at' => now(), 'resolution_note' => 'Return received by the seller.'])->save();
            $this->say($dispute, Auth::id(), '[Seller confirmed the item came back] Refund: ₦' . number_format($amount, 2));
        });
        $res = $refunds->refund($order->fresh(), $amount);
        $this->notify($dispute->buyer, $order, 'Return complete', '₦' . number_format($amount, 2) . ' is on its way back to you.');
        return response()->json(['message' => 'Done. The buyer is being refunded.' . (!$res['ok'] ? ' ⚠ ' . $res['message'] : ''), 'refund' => $res]);
    }

    /** Hand a return to Flockr's admins (seller said no, or didn't answer in time). */
    public function escalate(Dispute $dispute, string $why, ?int $byUser = null): void
    {
        $dispute->forceFill(['return_status' => 'escalated', 'status' => 'awaiting_admin'])->save();
        $this->say($dispute, $byUser ?? $dispute->seller_id, $why);
        $order = $dispute->order;
        $this->notify($dispute->buyer, $order, 'Your return is with Flockr', 'The seller didn\'t approve it, so Flockr will review and decide.');
        try { User::where('role', 'admin')->get()->each(fn ($a) => $this->notify($a, $order, 'Return needs a decision', "Order #{$order->reference}: return escalated.")); } catch (\Throwable) {}
    }

    /** POST /api/seller/repay — pay back a negative balance with Paystack. */
    public function repay(\App\Services\PaystackService $paystack, WalletService $wallet): JsonResponse
    {
        $owed = -min(0, $wallet->balance(Auth::id()));
        if ($owed <= 0) return response()->json(['message' => 'You don\'t owe anything.'], 422);
        $ref = 'REPAY-' . Auth::id() . '-' . strtoupper(\Illuminate\Support\Str::random(8));
        try {
            $data = $paystack->initializeGenericTransaction(Auth::user()->email, $owed, $ref, url('/seller/repay/callback'), ['type' => 'wallet_repay', 'user_id' => Auth::id()]);
        } catch (\Throwable $e) { return response()->json(['message' => 'Could not start the payment: ' . $e->getMessage()], 502); }
        return response()->json(['url' => $data['authorization_url'] ?? null, 'amount' => $owed]);
    }

    /** GET /seller/repay/callback?reference=… — Paystack sends the seller back here. */
    public function repayCallback(Request $request, \App\Services\PaystackService $paystack, WalletService $wallet)
    {
        $ref = (string) ($request->query('reference') ?? $request->query('trxref'));
        try {
            $d = $paystack->verifyTransaction($ref);
            $uid = (int) ($d['metadata']['user_id'] ?? 0);
            if (($d['status'] ?? null) === 'success' && ($d['metadata']['type'] ?? null) === 'wallet_repay' && $uid === Auth::id() && Cache::add("repay:{$ref}", 1, 86400 * 30)) {
                $wallet->post($uid, 'credit', ((int) $d['amount']) / 100, 'adjustment', null, "Repayment of returned-order balance ({$ref})");
                return redirect('/seller/dashboard')->with('success', 'Payment received. Thank you!');
            }
        } catch (\Throwable $e) { Log::error('Repay callback failed: ' . $e->getMessage()); }
        return redirect('/seller/dashboard')->with('error', 'We couldn\'t confirm that payment. If you were charged, contact support.');
    }
}
