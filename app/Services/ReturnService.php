<?php

namespace App\Services;

use App\Models\Dispute;
use App\Models\Order;
use Illuminate\Support\Carbon;

/** Return rules in one place: which policy applies, whether a return is allowed right now, and the money maths. */
class ReturnService
{
    public const OPEN_STATUSES = ['awaiting_seller', 'approved', 'in_transit', 'escalated'];

    /** The policy for an order: strictest tier across its items (shortest window, fewest allowed reasons). */
    public function policyFor(Order $order): array
    {
        if (!$order->relationLoaded('items')) $order->load('items.product.category');
        else $order->items->loadMissing('product.category');
        $tiers = [];
        foreach ($order->items as $item) {
            $name = strtolower((string) ($item->product?->category?->name ?? ''));
            $tier = 'standard';
            if ($name !== '') {
                foreach (config('returns.keywords') as $t => $words) {
                    foreach ($words as $w) if (str_contains($name, $w)) { $tier = $t; break 2; }
                }
            }
            $tiers[$tier] = true;
        }
        $tiers = array_keys($tiers) ?: ['standard'];
        $days = 99; $reasons = null; $label = []; $summary = [];
        foreach ($tiers as $t) {
            $cfg = config("returns.tiers.$t");
            $days = min($days, $cfg['days']);
            $reasons = $reasons === null ? $cfg['reasons'] : array_values(array_intersect($reasons, $cfg['reasons']));
            $label[] = $cfg['label']; $summary[] = $cfg['summary'];
        }
        $strict = count($tiers) === 1 ? $tiers[0] : (in_array('hygiene', $tiers) ? 'hygiene' : (in_array('custom', $tiers) ? 'custom' : 'electronics'));
        return [
            'tier'    => $strict,
            'days'    => $days,
            'reasons' => $reasons ?: ['damaged', 'wrong_item'],
            'summary' => count($tiers) === 1 ? $summary[0] : config("returns.tiers.$strict.summary"),
        ];
    }

    /** Policy for a set of products (product page / checkout), before any order exists. */
    public function policyForProducts(array $productIds): array
    {
        $fake = new Order();
        $fake->setRelation('items', \App\Models\Product::with('category')->whereIn('id', $productIds)->get()->map(function ($p) {
            $i = new \App\Models\OrderItem(); $i->setRelation('product', $p); return $i;
        }));
        $pol = $this->policyFor($fake);
        $pol['reason_labels'] = array_map(fn ($c) => config("returns.reasons.$c.label"), $pol['reasons']);
        return $pol;
    }

    public function reasonList(array $codes): array
    {
        $all = config('returns.reasons');
        return array_map(fn ($c) => ['code' => $c, 'label' => $all[$c]['label'], 'fault' => $all[$c]['fault'], 'proof' => $all[$c]['proof']], $codes);
    }

    public function isFault(string $reason): bool { return (bool) (config("returns.reasons.$reason.fault")); }

    /** When the buyer's return window started counting: delivery (the original one, even if the timer was shifted after a pause). */
    public function deliveredAt(Order $order): ?Carbon
    {
        $at = $order->getAttribute('delivered_at_original') ?: $order->delivered_at;
        return $at ? Carbon::parse($at) : null;
    }

    /** @return array{ok:bool,reason:?string,reasons:array,window_ends_at:?string,policy:array,safety_net:bool} */
    public function eligibility(Order $order): array
    {
        $policy = $this->policyFor($order);
        $out = ['ok' => false, 'reason' => null, 'reasons' => $this->reasonList($policy['reasons']), 'window_ends_at' => null, 'policy' => $policy, 'safety_net' => false];

        if (Dispute::where('order_id', $order->id)->exists()) { $out['reason'] = 'There is already a return or dispute for this order.'; return $out; }
        if ($order->status !== 'delivered') { $out['reason'] = $order->status === 'refunded' ? 'This order was already refunded.' : 'Returns open once the order is delivered.'; return $out; }

        $deliveredAt = $this->deliveredAt($order);
        if (!$deliveredAt) { $out['reason'] = 'Returns open once the order is delivered.'; return $out; }
        $ends = $deliveredAt->copy()->addDays($policy['days']);
        $out['window_ends_at'] = $ends->toIso8601String();

        // After "release money now" the normal window is closed; only a 24h wrong/damaged safety net remains
        if ($order->getAttribute('confirmed_at')) {
            $net = $order->getAttribute('safety_net_until') ? Carbon::parse($order->getAttribute('safety_net_until')) : null;
            if ($net && $net->isFuture()) {
                $fault = array_values(array_filter($policy['reasons'], fn ($r) => $this->isFault($r)));
                $out['reasons'] = $this->reasonList(array_values(array_intersect($fault, ['damaged', 'wrong_item'])));
                $out['window_ends_at'] = $net->toIso8601String();
                $out['safety_net'] = true;
                $out['ok'] = !empty($out['reasons']);
                $out['reason'] = $out['ok'] ? null : 'No return reasons are available for this order.';
                return $out;
            }
            $out['reason'] = 'You confirmed this order and the return window has closed.';
            return $out;
        }

        if (now()->gt($ends)) { $out['reason'] = "The return window for this order closed {$ends->format('j M')}."; return $out; }
        $out['ok'] = true;
        return $out;
    }

    /** Refund for an accepted/approved return. Fault = whole payment back; otherwise the item cost only (the buyer carries delivery). */
    public function refundAmount(Order $order, string $reason): float
    {
        $total = (float) $order->total;
        if ($this->isFault($reason)) return round($total, 2);
        return round(max(0, $total - (float) $order->shipping_fee), 2);
    }
}
