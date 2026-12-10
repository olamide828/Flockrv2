<?php

namespace App\Http\Controllers;

use App\Models\Order;
use App\Models\Product;
use App\Models\Video;
use App\Models\VideoView;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Carbon\Carbon;

class SellerController extends Controller
{
    public function dashboard(): Response
    {
        $seller = Auth::user();
        $period = 30; 

$stats = [
    'revenue' => Order::forSeller($seller->id)
    ->revenue()
    ->where('created_at', '>=', now()->subDays($period))
    ->sum(DB::raw('COALESCE(seller_earning, subtotal - platform_fee)')),
    'orders_count' => Order::forSeller($seller->id)
        ->revenue()
        ->where('created_at', '>=', now()->subDays($period))
        ->count(),
    'views_count'      => $seller->videos()->sum('views_count'),
    'followers_count'  => $seller->followers_count,
    'revenue_change'   => $this->changePercent($seller->id, 'revenue', $period),
    'orders_change'    => $this->changePercent($seller->id, 'orders', $period),
    'available_balance' => $seller->wallet_balance,
    'pending_escrow'    => (float) Order::forSeller($seller->id)->inEscrow()->sum(DB::raw('COALESCE(seller_earning, subtotal - platform_fee)')),
];

$stats = array_merge($stats, $this->escrowSummary($seller->id));




        $recentOrders = Order::forSeller($seller->id)
            ->with('buyer:id,name,username,avatar')
            ->withCount('items')
            ->latest()
            ->limit(12)
            ->get();

        $topProducts = $seller->products()
            ->withCount('orderItems')
            ->orderByDesc('order_items_count')
            ->limit(9)
            ->get(['id', 'name', 'price', 'images', 'orders_count', 'stock_quantity']);

        $recentVideos = $seller->videos()
            ->orderByDesc('created_at')
            ->limit(3)
            ->with('user:id,name,username')
            ->get(['id', 'ulid', 'user_id', 'title', 'thumbnail_url', 'status', 'views_count', 'likes_count', 'published_at']);


        $orders = $seller->orders()
    ->with(['seller:id,name,username,avatar', 'items.product'])
    ->latest()
    ->limit(20)
    ->get();

$savedProducts = $seller->savedProducts()
    ->with('seller:id,name,username,avatar,is_verified')
    ->get();

$savedProducts->each(fn($p) => $p->is_saved = true);

$savedVideos = $seller->savedVideos()
    ->with('user:id,name,username,avatar')
    ->get();

// ── Gamification ─────────────────────────────────────────────────────────
$totalVideos = $seller->videos()->count();
$totalViewsAllTime = $seller->videos()->sum('views_count');
$totalOrdersAllTime = Order::forSeller($seller->id)->paid()->count();

$xp = (int) round(
    ($totalVideos * 50) + ($totalViewsAllTime * 0.1) + ($totalOrdersAllTime * 100) + ($seller->followers_count * 5)
);

$levelThresholds = [0, 100, 300, 700, 1500, 3000, 6000, 12000, 25000, 50000];
$level = 1;
foreach ($levelThresholds as $i => $threshold) {
    if ($xp >= $threshold) $level = $i + 1;
}
$currentThreshold = $levelThresholds[$level - 1] ?? 0;
$nextThreshold = $levelThresholds[$level] ?? ($currentThreshold * 2);

$publishDates = $seller->videos()
    ->whereNotNull('published_at')
    ->orderByDesc('published_at')
    ->pluck('published_at')
    ->map(fn ($d) => $d->format('Y-m-d'))
    ->unique()
    ->values();

$streak = 0;
$cursor = now()->startOfDay();
foreach ($publishDates as $date) {
    if ($date === $cursor->format('Y-m-d')) {
        $streak++;
        $cursor->subDay();
    } else {
        break;
    }
}

$badges = [
    ['key' => 'first_sale',        'label' => 'First Sale',          'earned' => $totalOrdersAllTime >= 1],
    ['key' => 'ten_sales',         'label' => '10 Sales',            'earned' => $totalOrdersAllTime >= 10],
    ['key' => 'viral_debut',       'label' => 'Viral Debut',         'earned' => $seller->videos()->where('views_count', '>=', 1000)->exists()],
    ['key' => 'consistent',        'label' => 'Consistent Creator',  'earned' => $streak >= 3],
    ['key' => 'verified',          'label' => 'Trusted Seller',      'earned' => (bool) $seller->is_verified],
    ['key' => 'hundred_followers', 'label' => '100 Followers',       'earned' => $seller->followers_count >= 100],
];

$tips = [];
$videosNoHashtags = $seller->videos()->where(function ($q) {
    $q->whereNull('hashtags')->orWhereRaw("hashtags::text = '[]'");
})->count();
if ($videosNoHashtags > 0) {
    $tips[] = "Add hashtags to your videos — {$videosNoHashtags} of your videos have none, and hashtags help new viewers discover you.";
}
if ($totalVideos > 0 && $seller->videos()->where('is_for_sale', false)->exists()) {
    $untagged = $seller->videos()->where('is_for_sale', false)->count();
    $tips[] = "Tag products in your videos — {$untagged} of your videos have no products tagged, so they can't drive direct sales.";
}
if ($streak === 0) {
    $tips[] = "Post today to start a streak — consistent posting is one of the strongest signals for the For You feed.";
}
if ($totalVideos > 0 && $totalVideos < 5) {
    $tips[] = "Keep going — creators who post 5+ videos see significantly more consistent reach.";
}
if (empty($tips)) {
    $tips[] = "You're doing great! Keep posting consistently and engaging with comments to maintain momentum.";
}

$gamification = [
    'level'         => $level,
    'xp'            => $xp,
    'xp_into_level' => $xp - $currentThreshold,
    'xp_for_level'  => max(1, $nextThreshold - $currentThreshold),
    'streak_days'   => $streak,
    'badges'        => $badges,
    'tips'          => array_slice($tips, 0, 3),
    'total_videos'  => $totalVideos,
];

// Events this seller joined (live or finished) — powers the "Event results" card
$eventResults = \App\Models\EventParticipant::where('seller_id', $seller->id)
    ->with('event:id,title,status,ends_at,theme_color')
    ->latest()->limit(5)->get()
    ->filter(fn ($p) => $p->event)
    ->map(fn ($p) => [
        'event_id' => $p->event->id, 'title' => $p->event->title, 'status' => $p->event->status,
        'ends_at' => $p->event->ends_at, 'rank' => $p->final_stats['rank'] ?? null,
        'total_sellers' => $p->final_stats['total_sellers'] ?? null,
    ])->values();

// Creator Rewards KPI + this seller's own coupons (e.g. scavenger-hunt prizes they won as a buyer)
$creatorRewards = app(\App\Services\CreatorRewardsService::class)->progress($seller);
$coupons = \App\Models\Coupon::where('buyer_id', $seller->id)->whereNull('used_at')
    ->where(fn ($q) => $q->whereNull('expires_at')->orWhere('expires_at', '>', now()))
    ->latest()->limit(10)->get(['id', 'code', 'amount', 'min_order', 'expires_at']);

return Inertia::render('Seller/Dashboard', compact(
    'stats', 'recentOrders', 'topProducts', 'recentVideos',
    'orders', 'savedProducts', 'savedVideos', 'gamification', 'eventResults', 'creatorRewards', 'coupons'
));

}

    /**
     * GET /seller/analytics — the Pro analytics dashboard.
     * Gated on active subscription; renders a locked/upsell version otherwise.
     */
    public function analytics(Request $request): Response
    {
        $seller = Auth::user();

        if (!$seller->hasActiveSubscription()) {
            return Inertia::render('Seller/Analytics', [
                'locked' => true,
            ]);
        }

        $period = (int) $request->input('period', 30); // 7, 30, 90, or 0 = all-time
        $periodStart = $period > 0 ? now()->subDays($period)->startOfDay() : Carbon::createFromTimestamp(0);
        $prevStart   = $period > 0 ? now()->subDays($period * 2)->startOfDay() : null;
        $prevEnd     = $period > 0 ? now()->subDays($period)->startOfDay() : null;

        $sellerId  = $seller->id;
        $videoIds  = $seller->videos()->pluck('id');

        // Revenue-bearing orders: paid_at set, not refunded. More accurate than
        // the ->paid() scope, which only matches status === 'paid' and misses
        // orders that have since moved on to confirmed/shipped/delivered.
        $revenueOrders = fn () => Order::forSeller($sellerId)
            ->revenue();

        // ── Views — deduplicated to match the public views_count definition ──
        // Video::recordView() only bumps the public counter once per viewer
        // per 30 minutes, even though it always logs a video_views row. We
        // replay that same rule here so "Views" here means the same thing as
        // the number shown on the Dashboard and public profile.
        $dedupedIdsNow  = $this->dedupedViewIds($videoIds, $periodStart);
        $dedupedIdsPrev = $period > 0 ? $this->dedupedViewIds($videoIds, $prevStart, $prevEnd) : collect();

        // ── KPIs ────────────────────────────────────────────────────────────
        $revenueNow  = (clone $revenueOrders())->where('created_at', '>=', $periodStart)->sum(DB::raw('COALESCE(seller_earning, subtotal - platform_fee)'));
        $revenuePrev = $period > 0 ? (clone $revenueOrders())->whereBetween('created_at', [$prevStart, $prevEnd])->sum(DB::raw('COALESCE(seller_earning, subtotal - platform_fee)')) : 0;

        $ordersNow  = (clone $revenueOrders())->where('created_at', '>=', $periodStart)->count();
        $ordersPrev = $period > 0 ? (clone $revenueOrders())->whereBetween('created_at', [$prevStart, $prevEnd])->count() : 0;

        $aov = $ordersNow > 0 ? $revenueNow / $ordersNow : 0;

        $viewsNow  = $dedupedIdsNow->count();
        $viewsPrev = $dedupedIdsPrev->count();

        $watchSecondsNow = VideoView::whereIn('video_id', $videoIds)->where('created_at', '>=', $periodStart)->sum('watch_seconds');

        $followersNow  = DB::table('follows')->where('following_id', $sellerId)->where('created_at', '>=', $periodStart)->count();
        $followersPrev = $period > 0 ? DB::table('follows')->where('following_id', $sellerId)->whereBetween('created_at', [$prevStart, $prevEnd])->count() : 0;

        $pctChange = fn ($cur, $prev) => $prev > 0 ? round((($cur - $prev) / $prev) * 100, 1) : ($cur > 0 ? 100.0 : 0.0);

        $kpis = [
            'revenue'                => round($revenueNow, 2),
            'revenue_change'         => $pctChange($revenueNow, $revenuePrev),
            'orders'                 => $ordersNow,
            'orders_change'          => $pctChange($ordersNow, $ordersPrev),
            'aov'                    => round($aov, 2),
            'views'                  => $viewsNow,
            'views_change'           => $pctChange($viewsNow, $viewsPrev),
            'watch_hours'            => round($watchSecondsNow / 3600, 1),
            'new_followers'          => $followersNow,
            'new_followers_change'   => $pctChange($followersNow, $followersPrev),
            'total_followers'        => $seller->followers_count,
            'views_to_orders_rate'   => $viewsNow > 0 ? round(($ordersNow / $viewsNow) * 100, 2) : 0,
            'pending_escrow' => (float) Order::forSeller($sellerId)->inEscrow()->sum(DB::raw('COALESCE(seller_earning, subtotal - platform_fee)')),

        ];

        // ── Revenue trend (daily) ───────────────────────────────────────────
        $revenueTrend = (clone $revenueOrders())
            ->where('created_at', '>=', $periodStart)
            ->selectRaw('DATE(created_at) as date, SUM(COALESCE(seller_earning, subtotal - platform_fee)) as revenue, COUNT(*) as orders')
            ->groupBy('date')
            ->orderBy('date')
            ->get();

        // ── Order status breakdown (this period, all statuses incl. pending) ─
        $statusBreakdown = Order::forSeller($sellerId)
            ->where('created_at', '>=', $periodStart)
            ->select('status', DB::raw('count(*) as total'), DB::raw('SUM(total) as revenue'))
            ->groupBy('status')
            ->get();

        // ── Follower growth ──────────────────────────────────────────────────
        $followerGrowth = DB::table('follows')
            ->where('following_id', $sellerId)
            ->where('created_at', '>=', $periodStart)
            ->selectRaw('DATE(created_at) as date, COUNT(*) as new_followers')
            ->groupBy('date')
            ->orderBy('date')
            ->get();

        // ── Retention (percent-bucket, real data from video_views.watch_percent) ─
        // NOTE: uses ALL raw watch events (not deduped) on purpose — a rewatch
        // is genuine re-engagement signal for retention/watch-time, distinct
        // from the deduped "Views" headline number above.
        $retentionRow = VideoView::whereIn('video_id', $videoIds)
            ->where('created_at', '>=', $periodStart)
            ->selectRaw('
                COUNT(*) as total,
                SUM(CASE WHEN watch_percent >= 10 THEN 1 ELSE 0 END) as r10,
                SUM(CASE WHEN watch_percent >= 25 THEN 1 ELSE 0 END) as r25,
                SUM(CASE WHEN watch_percent >= 50 THEN 1 ELSE 0 END) as r50,
                SUM(CASE WHEN watch_percent >= 75 THEN 1 ELSE 0 END) as r75,
                SUM(CASE WHEN watch_percent >= 90 THEN 1 ELSE 0 END) as r90,
                SUM(CASE WHEN watch_percent >= 100 THEN 1 ELSE 0 END) as r100
            ')
            ->first();

        $totalViewsForRetention = (int) ($retentionRow->total ?? 0);
        $retention = collect([10, 25, 50, 75, 90, 100])->map(function ($t) use ($retentionRow, $totalViewsForRetention) {
            $reached = (int) ($retentionRow->{'r' . $t} ?? 0);
            return [
                'threshold' => $t,
                'reached'   => $reached,
                'total'     => $totalViewsForRetention,
                'pct'       => $totalViewsForRetention > 0 ? round(($reached / $totalViewsForRetention) * 100, 1) : 0,
            ];
        })->values();

        // ── Audience split — uses the same deduped view set as the KPI ───────
        $audienceRow = VideoView::whereIn('id', $dedupedIdsNow)
            ->selectRaw('
                COUNT(*) as total_views,
                COUNT(DISTINCT user_id) as unique_logged_in,
                SUM(CASE WHEN user_id IS NULL THEN 1 ELSE 0 END) as guest_views
            ')
            ->first();

        $audience = [
            'total_views'       => (int) ($audienceRow->total_views ?? 0),
            'unique_logged_in'  => (int) ($audienceRow->unique_logged_in ?? 0),
            'guest_views'       => (int) ($audienceRow->guest_views ?? 0),
        ];

        // ── Top videos (this period) ────────────────────────────────────────
        $watchStatsByVideo = VideoView::whereIn('video_id', $videoIds)
            ->where('created_at', '>=', $periodStart)
            ->select('video_id',
                DB::raw('AVG(watch_percent) as avg_watch_percent'),
                DB::raw('SUM(watch_seconds) as total_watch_seconds'))
            ->groupBy('video_id')
            ->get()
            ->keyBy('video_id');

        $dedupedCountByVideo = VideoView::whereIn('id', $dedupedIdsNow)
            ->select('video_id', DB::raw('count(*) as cnt'))
            ->groupBy('video_id')
            ->pluck('cnt', 'video_id');

        $topVideos = Video::where('user_id', $sellerId)
            ->select('id', 'ulid', 'title', 'thumbnail_url', 'views_count', 'likes_count', 'comments_count', 'shares_count', 'saves_count', 'duration_seconds', 'published_at')
            ->orderByDesc('views_count')
            ->limit(6)
            ->get()
            ->map(function ($v) use ($watchStatsByVideo, $dedupedCountByVideo) {
                $w = $watchStatsByVideo->get($v->id);
                $v->period_views = (int) ($dedupedCountByVideo->get($v->id) ?? 0);
                $v->avg_watch_percent = round((float) ($w->avg_watch_percent ?? 0), 1);
                $v->total_watch_seconds = (int) ($w->total_watch_seconds ?? 0);
                return $v;
            });

        // ── Top products (this period, by revenue) ──────────────────────────
        $topProductRevenue = DB::table('order_items')
            ->join('orders', 'orders.id', '=', 'order_items.order_id')
            ->where('orders.seller_id', $sellerId)
            ->whereNotNull('orders.paid_at')
            ->where('orders.status', '!=', 'refunded')
            ->where('orders.created_at', '>=', $periodStart)
            ->select('order_items.product_id', 'order_items.product_name',
                DB::raw('SUM(order_items.total) as revenue'),
                DB::raw('SUM(order_items.quantity) as units_sold'))
            ->groupBy('order_items.product_id', 'order_items.product_name')
            ->orderByDesc('revenue')
            ->limit(6)
            ->get();

        $productMeta = Product::whereIn('id', $topProductRevenue->pluck('product_id'))
            ->select('id', 'name', 'images', 'views_count', 'saves_count', 'orders_count')
            ->get()
            ->keyBy('id');

        $topProducts = $topProductRevenue->map(function ($row) use ($productMeta) {
            $p = $productMeta->get($row->product_id);
            return [
                'id'            => $row->product_id,
                'name'          => $row->product_name,
                'revenue'       => (float) $row->revenue,
                'units_sold'    => (int) $row->units_sold,
                'primary_image' => $p?->primary_image,
                'views_count'   => $p?->views_count ?? 0,
                'saves_count'   => $p?->saves_count ?? 0,
                'orders_count'  => $p?->orders_count ?? 0,
                'view_to_order_rate' => ($p && $p->views_count > 0) ? round(($p->orders_count / $p->views_count) * 100, 2) : 0,
            ];
        });

        // ── Best time to sell — day-of-week × hour heatmap ──────────────────
        $salesTiming = (clone $revenueOrders())
            ->where('created_at', '>=', $periodStart)
            ->selectRaw('EXTRACT(DOW FROM created_at) as dow, EXTRACT(HOUR FROM created_at) as hour, COUNT(*) as orders, SUM(COALESCE(seller_earning, subtotal - platform_fee)) as revenue')
            ->groupBy('dow', 'hour')
            ->get();

        return Inertia::render('Seller/Analytics', [
            'locked'           => false,
            'period'           => $period,
            'kpis'             => $kpis,
            'revenueTrend'     => $revenueTrend,
            'statusBreakdown'  => $statusBreakdown,
            'followerGrowth'   => $followerGrowth,
            'retention'        => $retention,
            'audience'         => $audience,
            'topVideos'        => $topVideos,
            'topProducts'      => $topProducts,
            'salesTiming'      => $salesTiming,
        ]);
    }

    public function videos(): Response
    {
        $videos = Auth::user()->videos()
        ->with('user:id,username,name,avatar')
            ->withCount(['likes', 'comments'])
            ->orderByDesc('created_at')
            ->paginate(20);

        $username = Auth::user()->username;
        $videos->through(function ($v) use ($username) {
            // Older rows can be missing a ulid, which produced /@name/video/ (404). Backfill on the spot.
            if (empty($v->ulid)) {
                $v->ulid = (string) \Illuminate\Support\Str::ulid();
                $v->saveQuietly();
            }
            $v->setAttribute('watch_url', "/@{$username}/video/{$v->ulid}");
            return $v;
        });

        return Inertia::render('Seller/Videos', ['videos' => $videos]);
    }

    public function products(): Response
    {
        $products = Auth::user()->products()
            ->with('category:id,name')
            ->withCount('orderItems')
            ->orderByDesc('created_at')
            ->paginate(20);

        return Inertia::render('Seller/Products', ['products' => $products]);
    }

    public function orders(): Response
    {
        $sellerId = Auth::id();
        $earning  = DB::raw('COALESCE(seller_earning, subtotal - platform_fee)');

        $orders = Order::forSeller($sellerId)
            ->with(['buyer:id,name,username,avatar', 'items.product' => fn ($q) => $q->withTrashed()])
            ->withCount('items')
            ->latest()
            ->paginate(50)
            ->withQueryString();

        $statusCounts = Order::forSeller($sellerId)
            ->select('status', DB::raw('count(*) as total'))
            ->groupBy('status')
            ->pluck('total', 'status');

        // Money summary shown at the top of the page (all orders, not just this page)
        $summary = [
            'in_escrow'   => (float) Order::forSeller($sellerId)->inEscrow()->sum($earning),
            'released'    => (float) Order::forSeller($sellerId)->revenue()->whereNotNull('escrow_released_at')->sum($earning),
            'next_release' => Order::forSeller($sellerId)->inEscrow()->whereNotNull('delivered_at')->min('delivered_at'),
        ];

        return Inertia::render('Seller/Orders', [
            'orders'  => $orders,
            'stats'   => $statusCounts,
            'summary' => $summary,
        ]);
    }

    public function payouts(): Response
    {
        $payouts = \App\Models\Payout::where('seller_id', Auth::id())->latest()->paginate(20);
        $balance = Auth::user()->wallet_balance;
        return Inertia::render('Seller/Payouts', compact('payouts', 'balance'));
    }

    public function settings(): Response
    {
        return Inertia::render('Settings/Profile');
    }

    public function stats(): JsonResponse
{
    $seller = Auth::user();
    return response()->json([
        'wallet_balance'     => $seller->wallet_balance,
        'total_sales'        => $seller->total_sales,
        'revenue_total'      => $seller->revenue_total,
        'pending_escrow'     => (float) Order::forSeller($seller->id)->inEscrow()->sum(DB::raw('COALESCE(seller_earning, subtotal - platform_fee)')),
    ]);
}

    public function payoutsApi(): JsonResponse
    {
        return response()->json(
            \App\Models\Payout::where('seller_id', Auth::id())->latest()->paginate(10)
        );
    }

    // ── Helpers ───────────────────────────────────────────────────────────────

    /**
     * Replays Video::recordView()'s 30-minute-per-viewer cooldown against the
     * raw video_views log, returning the IDs of rows that "count" as a fresh
     * view — i.e. the same rule that governs the public views_count counter.
     * Postgres-specific (uses LAG window function).
     */
    private function dedupedViewIds(Collection $videoIds, Carbon $periodStart, ?Carbon $periodEnd = null): Collection
    {
        if ($videoIds->isEmpty()) {
            return collect();
        }

        $ids = $videoIds->map(fn ($v) => (int) $v)->implode(',');
        if ($ids === '') {
            return collect();
        }

        $sql = "
            SELECT id FROM (
                SELECT id, created_at,
                    LAG(created_at) OVER (
                        PARTITION BY video_id, COALESCE(user_id::text, session_id)
                        ORDER BY created_at
                    ) AS prev_created_at
                FROM video_views
                WHERE video_id IN ($ids) AND created_at >= ?" . ($periodEnd ? ' AND created_at < ?' : '') . "
            ) ranked
            WHERE prev_created_at IS NULL OR created_at - prev_created_at > INTERVAL '30 minutes'
        ";

        $bindings = $periodEnd ? [$periodStart, $periodEnd] : [$periodStart];
        $rows = DB::select($sql, $bindings);

        return collect($rows)->pluck('id');
    }

  
private function changePercent(int $sellerId, string $metric, int $days): float
{
    $current = Order::forSeller($sellerId)
        ->revenue()
        ->where('created_at', '>=', now()->subDays($days));

    $previous = Order::forSeller($sellerId)
        ->revenue()
        ->whereBetween('created_at', [now()->subDays($days * 2), now()->subDays($days)]);

    [$cur, $prev] = match ($metric) {
    'revenue' => [$current->sum(DB::raw('COALESCE(seller_earning, subtotal - platform_fee)')), $previous->sum(DB::raw('COALESCE(seller_earning, subtotal - platform_fee)'))],
    default => [$current->count(), $previous->count()],
};

    if ($prev == 0)
        return $cur > 0 ? 100 : 0;
    return round((($cur - $prev) / $prev) * 100, 1);
}


    /**
     * Where the seller's money is right now. Same numbers feed the dashboard,
     * analytics and the Payouts page so they can never disagree.
     */
    private function escrowSummary(int $sellerId): array
    {
        $earning = DB::raw('COALESCE(seller_earning, subtotal - platform_fee)');

        $inTransit = (float) Order::forSeller($sellerId)->inEscrow()
            ->whereIn('status', ['paid', 'confirmed', 'processing', 'shipped'])->sum($earning);
        $awaitingRelease = (float) Order::forSeller($sellerId)->inEscrow()
            ->where('status', 'delivered')->sum($earning);
        $disputed = (float) Order::forSeller($sellerId)->inEscrow()
            ->where('status', 'disputed')->sum($earning);

        $nextRelease = Order::forSeller($sellerId)->inEscrow()
            ->where('status', 'delivered')->whereNotNull('delivered_at')
            ->orderBy('delivered_at')->value('delivered_at');

        $upcoming = Order::forSeller($sellerId)->inEscrow()
            ->with('buyer:id,name,username')
            ->orderByRaw("CASE status WHEN 'delivered' THEN 0 ELSE 1 END")
            ->orderBy('delivered_at')->orderByDesc('paid_at')
            ->limit(6)->get()
            ->map(fn (Order $o) => [
                'id'         => $o->id,
                'reference'  => $o->reference,
                'status'     => $o->status,
                'amount'     => $o->sellerAmount(),
                'buyer'      => $o->buyer?->name,
                'releases_at'=> $o->status === 'delivered' && $o->delivered_at ? $o->delivered_at->copy()->addDays(3)->toIso8601String() : null,
            ]);

        return [
            'escrow_in_transit'       => $inTransit,
            'escrow_awaiting_release' => $awaitingRelease,
            'escrow_disputed'         => $disputed,
            'escrow_next_release_at'  => $nextRelease ? \Carbon\Carbon::parse($nextRelease)->addDays(3)->toIso8601String() : null,
            'escrow_orders'           => $upcoming,
            'pending_payout'          => (float) \App\Models\Payout::where('seller_id', $sellerId)->where('status', 'pending')->sum('amount'),
            'lifetime_released'       => (float) \App\Models\WalletTransaction::where('user_id', $sellerId)->where('source', 'sale')->sum('amount'),
        ];
    }

    public function requestPayout(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'amount' => 'required|numeric|min:1000',
        ]);

        $seller = Auth::user();
        $amt    = round((float) $validated['amount'], 2);

        $bal = app(\App\Services\WalletService::class)->balance($seller->id);
        if ($bal < 0) {
            return response()->json(['message' => 'You owe ₦' . number_format(-$bal, 2) . ' from returned orders. Payouts are paused until it is repaid (it also comes off your next sales automatically).'], 422);
        }

        if (!$seller->paystack_recipient_code) {
            return response()->json(['message' => 'Please connect a bank account in Settings before requesting a payout.'], 422);
        }

        try {
            $payout = DB::transaction(function () use ($seller, $amt) {
                // Lock first so two taps / two tabs can't both pass the checks below.
                \App\Models\User::whereKey($seller->id)->lockForUpdate()->firstOrFail();

                if (\App\Models\Payout::where('seller_id', $seller->id)->where('status', 'pending')->exists()) {
                    abort(422, 'You have a pending payout request. Wait for it to be processed before requesting another.');
                }

                $balance = app(\App\Services\WalletService::class)->balance($seller->id);
                if ($amt > $balance) {
                    abort(422, 'Insufficient balance. Your available balance is ₦' . number_format($balance, 2));
                }

                app(\App\Services\WalletService::class)->post(
                    userId: $seller->id,
                    type: 'debit',
                    amount: $amt,
                    source: 'payout',
                    description: 'Payout withdrawal request',
                );

                return \App\Models\Payout::create([
                    'seller_id' => $seller->id,
                    'amount'    => $amt,
                    'status'    => 'pending',
                ]);
            });
        } catch (\Symfony\Component\HttpKernel\Exception\HttpException $e) {
            return response()->json(['message' => $e->getMessage()], $e->getStatusCode());
        }

        return response()->json($payout, 201);
    }
}
