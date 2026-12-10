<?php

namespace App\Http\Controllers;

use App\Jobs\ProcessProductImage;
use App\Models\Category;
use App\Models\Order;
use App\Models\Product;
use App\Models\ProductSku;
use App\Models\Review;
use App\Services\JinaService;
use App\Services\StorageService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;

class ProductController extends Controller
{

    /**
     * Commission is taken OUT of the seller's listed price. The buyer pays exactly the
     * listed price; the seller receives price minus Flockr's % (5% standard, Pro rate if subscribed).
     */
    private function commissionPercent(?\App\Models\User $seller): float
    {
        return (float) (($seller && $seller->hasActiveSubscription())
            ? config('flockr.pro_platform_fee_percent', 3)
            : config('flockr.platform_fee_percent', 5));
    }

    private function commissionProps(): array
    {
        return [
            'commissionPercent' => $this->commissionPercent(Auth::user()),
            'standardPercent'   => (float) config('flockr.platform_fee_percent', 5),
            'proPercent'        => (float) config('flockr.pro_platform_fee_percent', 3),
            'isPro'             => (bool) Auth::user()?->hasActiveSubscription(),
        ];
    }

    /** What the seller keeps from a listed price (informational copy stored on the product). */
    private function sellerReceives(float $price, ?\App\Models\User $seller): float
    {
        return round($price * (1 - $this->commissionPercent($seller) / 100), 2);
    }

    public function __construct(
        private readonly JinaService $jina,
        private readonly StorageService $storage,
    ) {
    }

    // ── Helper: IDs of sellers this user has blocked (or been blocked by) ─────
    private function blockedSellerIds(): array
    {
        $userId = Auth::id();
        if (!$userId)
            return [];

        return DB::table('user_blocks')
            ->where('blocker_id', $userId)
            ->orWhere('blocked_id', $userId)
            ->get()
            ->map(fn($row) => $row->blocker_id === $userId ? $row->blocked_id : $row->blocker_id)
            ->unique()
            ->values()
            ->toArray();
    }

    // ── Inertia Pages ─────────────────────────────────────────────────────────

    public function shop(): Response
{
    $blocked    = $this->blockedSellerIds();
    $categories = Category::where('is_active', true)->orderBy('sort_order')->get();

    // Personalised: what this person has shown interest in first (same signals the video feed uses),
    // then products from sellers they follow, then what's popular. Brand-new visitors just get popular.
    $userId = Auth::id();
    $baseQ = fn () => Product::active()
        ->when(!empty($blocked), fn($q) => $q->whereNotIn('seller_id', $blocked))
        ->with(['seller' => fn($q) => $q->select('id', 'name', 'username', 'avatar', 'is_verified')
        ->withActiveSubscriptionFlag()])
        ->withCount('orderItems');

    $aff = [];
    try { $aff = app(\App\Services\FeedService::class)->getUserAffinities($userId, session()->getId()); } catch (\Throwable) {}

    $personal = collect();
    if (!empty($aff['categories'])) {
        $personal = $personal->concat($baseQ()->whereIn('category_id', array_keys($aff['categories']))->orderByDesc('order_items_count')->limit(14)->get());
    }
    $followed = $userId ? \DB::table('follows')->where('follower_id', $userId)->limit(200)->pluck('following_id')->all() : [];
    $sellerIds = array_values(array_unique(array_merge($followed, array_map('intval', array_keys($aff['sellers'] ?? [])))));
    if ($sellerIds) {
        $personal = $personal->concat($baseQ()->whereIn('seller_id', $sellerIds)->latest()->limit(8)->get());
    }
    $popular = $baseQ()->orderByDesc('order_items_count')->limit(24)->get();

    // personal picks first (light daily shuffle so the shelf isn't frozen), then popular fill
    $featured = $personal->unique('id')->values()
        ->shuffle(crc32(($userId ?? 'g') . now()->format('Ymd')))
        ->concat($popular)->unique('id')->take(24)->values();

    // ── batch-fetch is_saved for current user ─────────────────────────────
    if ($userId) {
        $savedIds = \DB::table('product_saves')
            ->where('user_id', $userId)
            ->whereIn('product_id', $featured->pluck('id')->toArray())
            ->pluck('product_id')
            ->flip()
            ->toArray();

        $featured->each(function ($product) use ($savedIds) {
            $product->is_saved = isset($savedIds[$product->id]);
        });
    } else {
        $featured->each(fn($p) => $p->is_saved = false);
    }
    // ─────────────────────────────────────────────────────────────────────

    return Inertia::render('Shop/Index', [
        'categories'       => $categories,
        'featuredProducts' => $featured,
    ]);
}

    public function show(string $username, Product $product): Response
    {
        if ($product->status !== 'active' || $product->trashed()) {
    return Inertia::render('Errors/ProductGone', [
        'categoryName' => $product->category?->name,
        'categoryId'   => $product->category_id,
    ]);
}

        $blocked = $this->blockedSellerIds();
        abort_if(in_array($product->seller_id, $blocked), 404);
        abort_if(!\App\Support\AgeGate::productAllowed($product) && $product->seller_id !== Auth::id(), 404);

        $product->load([
            'seller' => fn($q) => $q->select([
                'id', 'name', 'username', 'avatar', 'is_verified',
                'total_sales', 'location', 'avg_rating', 'total_reviews',
            ]),
            'category:id,name',
            'videos' => fn($q) => $q->where('status', 'active')
                ->whereHas('user')
                ->when(!empty($blocked), fn($v) => $v->whereNotIn('user_id', $blocked))
                ->with('user:id,name,username')
                ->limit(6),
        ]);

        abort_if(!$product->seller || $product->seller->username !== $username, 404);

        $product->increment('views_count');

        // Similar products
        $similar = collect();
        try {
            $similar = $this->jina->similarProducts($product, 6);
            if (!empty($blocked)) {
                $similar = $similar->filter(fn($p) => !in_array($p->seller_id, $blocked))->values();
            }
            $similar->load('seller:id,name,username,avatar,is_verified');
        } catch (\Throwable) {}

        $isSaved = Auth::check()
            && $product->savedByUsers()->where('user_id', Auth::id())->exists();

        // ── Per-product rating ────────────────────────────────────────────────
        $productAvgRating    = (float) ($product->avg_rating ?? 0);
        $productTotalReviews = (int)   ($product->total_reviews ?? 0);

        // ── Initial reviews for this specific product ─────────────────────────
        $reviews = Review::where('product_id', $product->id)
            ->with('buyer:id,name,avatar')
            ->latest()
            ->limit(10)
            ->get()
            ->map(fn($r) => array_merge($r->toArray(), [
                'photo_urls' => $r->photo_urls,
                'buyer'      => array_merge($r->buyer?->toArray() ?? [], [
                    'avatar_url' => $r->buyer?->avatar_url,
                ]),
            ]));

        // ── Find an eligible order for the review form ────────────────────────
        $userOrderId = null;
        try {
            if ($user = Auth::user()) {
                $eligibleOrder = Order::where('buyer_id', $user->id)
                    ->where('seller_id', $product->seller_id)
                    ->where('status', 'delivered')
                    ->whereHas('items', fn($q) => $q->where('product_id', $product->id))
                    ->whereDoesntHave('review')  // no existing review for this order
                    ->latest()
                    ->first();
                $userOrderId = $eligibleOrder?->id;
            }
        } catch (\Throwable) {}

        return Inertia::render('Product/Show', [
            'product'        => array_merge($product->toArray(), [
                'is_saved'          => $isSaved,
                // Per-product rating (shown on this product page)
                'avg_rating'        => $productAvgRating,
                'total_reviews'     => $productTotalReviews,
                // Seller overall rating (shown on seller card)
                'seller'            => array_merge($product->seller->toArray(), [
                    'avg_rating'    => (float) ($product->seller->avg_rating ?? 0),
                    'total_reviews' => (int)   ($product->seller->total_reviews ?? 0),
                    'avatar_url'    => $product->seller->avatar_url,
                ]),
            ]),
            'similarProducts' => $similar,
            'reviews'         => $reviews,
            'userOrderId'     => $userOrderId,
        ]);
    }

    public function create(): Response
    {
        return Inertia::render('Seller/ProductCreate', array_merge([
            'categories' => Category::where('is_active', true)->orderBy('sort_order')->get(),
        ], $this->commissionProps()));
    }

    public function edit(Product $product): Response
    {
        abort_unless(Auth::id() === $product->seller_id, 403);
        return Inertia::render('Seller/ProductEdit', array_merge([
            'product' => $product,
            'categories' => Category::where('is_active', true)->get(),
        ], $this->commissionProps()));
    }

    // ── API ───────────────────────────────────────────────────────────────────

    /** GET /api/shop/products */
    public function apiIndex(Request $request): JsonResponse
    {
        $blocked = $this->blockedSellerIds();

        $query = Product::active()
            ->when(!empty($blocked), fn($q) => $q->whereNotIn('seller_id', $blocked))
            ->with('seller:id,name,username,avatar,is_verified')
            ->withCount('orderItems');

        if ($request->filled('category_id')) {
            $query->where('category_id', $request->category_id);
        }
        if ($request->filled('price_min')) {
            $query->where('price', '>=', (float) $request->price_min);
        }
        if ($request->filled('price_max') && (float) $request->price_max > 0) {
            $query->where('price', '<=', (float) $request->price_max);
        }
        if ($request->filled('condition')) {
            $query->where('condition', $request->condition);
        }
        if ($request->filled('seller_id')) {
            $query->where('seller_id', $request->seller_id);
        }
      if ($request->filled('q')) {
    $q = $request->q;
    $query->where(
        fn($query) =>
        $query->where('name', 'ilike', "%{$q}%")
              ->orWhere('description', 'ilike', "%{$q}%")
              ->orWhereRaw("tags::text ilike ?", ["%{$q}%"])
    );
}

        $query = match ($request->input('sort', 'popular')) {
            'newest' => $query->latest(),
            'price_asc' => $query->orderBy('price'),
            'price_desc' => $query->orderByDesc('price'),
            default => $query->orderByDesc('order_items_count'),
        };

        $products = $query->paginate($request->input('per_page', 24));

        // ── Batch-fetch is_saved for current user (3 lines, no N+1) ──────────
        $userId = Auth::id();
        if ($userId) {
            $pageIds  = collect($products->items())->pluck('id')->toArray();
            $savedIds = \DB::table('product_saves')
                ->where('user_id', $userId)
                ->whereIn('product_id', $pageIds)
                ->pluck('product_id')
                ->flip()
                ->toArray();

            $products->getCollection()->transform(function ($product) use ($savedIds) {
                $product->is_saved = isset($savedIds[$product->id]);
                return $product;
            });
        } else {
            $products->getCollection()->transform(function ($product) {
                $product->is_saved = false;
                return $product;
            });
        }

        return response()->json($products);
    }

        public function report(Request $request, Product $product): JsonResponse
    {
        if (Auth::id() === $product->seller_id) {
            return response()->json(['message' => 'You cannot report your own product.'], 422);
        }

        $validated = $request->validate([
            'reason'      => 'required|string|max:200',
            'description' => 'nullable|string|max:500',
        ]);

        $fullReason = "[Product: {$product->slug}] {$validated['reason']}"
            . ($validated['description'] ? ": {$validated['description']}" : '');

        \App\Models\Report::create([
            'reporter_id' => Auth::id(),
            'reported_id' => $product->seller_id,
            'reason'      => $fullReason,
            'status'      => 'pending',
        ]);

        return response()->json(['message' => 'Report submitted. Our team will review it.']);
    }


    /** POST /api/products */
    public function store(Request $request): JsonResponse
{
    if (!Auth::check() || Auth::user()->role !== 'seller') {
        return response()->json(['message' => 'Only sellers can create products.'], 403);
    }
    $owed = -min(0, app(\App\Services\WalletService::class)->balance(Auth::id()));
    if ($owed > 0) {
        return response()->json(['message' => 'You owe ₦' . number_format($owed, 2) . ' from returned orders. Repay it to list new products.'], 422);
    }

    $validated = $request->validate([
        'name'             => 'required|string|max:200',
        'description'      => 'nullable|string|max:5000',
        'price'            => 'required|numeric|min:1|max:100000000', // what the BUYER pays (commission is deducted from this)
        'compare_price'    => 'nullable|numeric|min:1',
        'stock_quantity'   => 'required|integer|min:1',
        'category_id'      => 'nullable|exists:categories,id',
        'condition'        => 'required|in:new,used,refurbished',
        'ships_nationwide' => 'boolean',
        'shipping_fee'     => 'nullable|numeric|min:0',
        'tags'             => 'nullable|array|max:20',
        'attributes'       => 'nullable|array',
    ]);

    // No markup: buyer pays the listed price; Flockr's commission is deducted from the seller's side.
    $listedPrice = round((float) $validated['price'], 2);
    $sellerPrice = $this->sellerReceives($listedPrice, Auth::user());

    $baseSlug = Str::slug($validated['name']);
    $slug = $baseSlug;
    $i = 1;
    while (Product::where('slug', $slug)->exists()) {
        $slug = $baseSlug . '-' . $i++;
    }

    $product = Auth::user()->products()->create([
        ...$validated,
        'price'        => $listedPrice,   // what buyer sees and pays
        'seller_price' => $sellerPrice,   // informational: what seller keeps after commission
        'slug'         => $slug,
        'tags'         => \App\Services\HashtagService::normalize($validated['tags'] ?? []),
        'status'       => 'active',
        'location'     => Auth::user()->location,
    ]);

    app(\App\Services\HashtagService::class)->sync([], $product->tags ?? [], 'products');

    // Notify followers
    $seller = Auth::user();
    $seller->followers()->chunk(100, function ($followers) use ($product) {
        foreach ($followers as $follower) {
            $follower->notify(new \App\Notifications\NewProductNotification($product));
        }
    });

    return response()->json($product, 201);
}


    /** PUT /api/products/{product} */
public function update(Request $request, Product $product): JsonResponse
{
    abort_unless(Auth::id() === $product->seller_id, 403);

    $validated = $request->validate([
        'name'             => 'sometimes|string|max:200',
        'description'      => 'nullable|string|max:5000',
        'price'            => 'sometimes|numeric|min:1|max:100000000',
        'compare_price'    => 'nullable|numeric|min:1',
        'stock_quantity'   => 'sometimes|integer|min:0',
        'status'           => 'sometimes|in:draft,active,archived',
        'condition'        => 'sometimes|in:new,used,refurbished',
        'ships_nationwide' => 'sometimes|boolean',
        'shipping_fee'     => 'nullable|numeric|min:0',
        'category_id'      => 'nullable|exists:categories,id',
        'tags'             => 'nullable|array',
        'attributes'       => 'nullable|array',
    ]);

    if (isset($validated['price'])) {
        $validated['price']        = round((float) $validated['price'], 2);
        $validated['seller_price'] = $this->sellerReceives($validated['price'], Auth::user());
    }

    if (isset($validated['name']) && $validated['name'] !== $product->name) {
        $baseSlug = Str::slug($validated['name']);
        $slug = $baseSlug;
        $i = 1;
        while (Product::where('slug', $slug)->where('id', '!=', $product->id)->exists()) {
            $slug = $baseSlug . '-' . $i++;
        }
        $validated['slug'] = $slug;
    }

    $stockBefore = (int) $product->stock_quantity;
    $oldTags = $product->tags ?? [];
    if (array_key_exists('tags', $validated)) $validated['tags'] = \App\Services\HashtagService::normalize($validated['tags'] ?? []);
    $product->update($validated);
    if (array_key_exists('tags', $validated)) app(\App\Services\HashtagService::class)->sync($oldTags, $validated['tags'], 'products');
    $product = $product->fresh();

    // Seller edited stock from 0 → positive: same alerts as the Restock button
    if ($stockBefore <= 0 && (int) $product->stock_quantity > 0) {
        app(\App\Services\RestockService::class)->announce($product);
        $product = $product->fresh();
    }

    return response()->json($product);
}

    /** DELETE /api/products/{product} */
    public function destroy(Product $product): JsonResponse
    {
        abort_unless(Auth::id() === $product->seller_id || Auth::user()->isAdmin(), 403);
        $product->delete();
        return response()->json(['message' => 'Product deleted.']);
    }

    /** POST /api/products/{product}/save */
    public function save(Product $product): JsonResponse
    {
        $user = Auth::user();
        $saved = $product->savedByUsers()->where('user_id', $user->id)->exists();

        if ($saved) {
            $product->savedByUsers()->detach($user->id);
            $product->decrement('saves_count');
        } else {
            $product->savedByUsers()->attach($user->id);
            $product->increment('saves_count');
        }

        return response()->json(['saved' => !$saved]);
    }

   
    public function uploadImages(Request $request, Product $product): JsonResponse
    {
        if (Auth::id() !== $product->seller_id) {
            return response()->json(['message' => 'Unauthorized.'], 403);
        }
 
        $request->validate([
            'images'   => 'required|array|max:6',
            'images.*' => 'image|mimes:jpg,jpeg,png,webp|max:5120', // 5MB each
        ]);
 
        try {
            $existingImages = $product->images ?? [];
            $newKeys        = [];
 
            foreach ($request->file('images') as $file) {
                // Save original image immediately (fast response to seller)
                $key       = $this->storage->uploadImage($file, 'products');
                $newKeys[] = $key;
            }
 
            // Merge new keys with existing
            $allImages = array_merge($existingImages, $newKeys);
            $product->update(['images' => $allImages]);
 
            // Dispatch background processing job for each new image
            // Job will: remove background → white canvas → shadow → replace key in DB
            $removeBgEnabled = !empty(config('services.remove_bg.api_key'));
 
            if ($removeBgEnabled) {
                foreach ($newKeys as $i => $key) {
                    $imageIndex = count($existingImages) + $i; // position in full array
                    ProcessProductImage::dispatch($product->id, $key, $imageIndex);
                        // <!-- ->onQueue('images'); // separate queue so it doesn't block other jobs -->
                }
            }
 
            // Return URLs immediately — frontend shows originals while jobs run
            $fresh     = $product->fresh();
            $imageUrls = array_map(
                fn ($k) => $this->storage->url($k),
                $fresh->images
            );
 
            return response()->json([
                'images'     => $imageUrls,
                'processing' => $removeBgEnabled, // tells frontend whether to show "enhancing" state
                'message'    => $removeBgEnabled
                    ? 'Images uploaded. Background removal is running in background.'
                    : 'Images uploaded successfully.',
            ]);
 
        } catch (\Throwable $e) {
            Log::error('Product image upload failed', ['error' => $e->getMessage()]);
            return response()->json(['message' => 'Image upload failed: ' . $e->getMessage()], 500);
        }
    }

    public function generateSummary(Request $request): JsonResponse
{
    try {
        $request->validate([
            'product_id' => ['required', 'integer', 'exists:products,id'],
        ]);

        $product = Product::with('seller:id,name,username')->findOrFail($request->product_id);

        $prompt = "Create an engaging ecommerce product summary not more or less than 50 words, based on both the text details AND what you see in the attached image(s).

CRITICAL INSTRUCTION: Return ONLY the summary itself. Do NOT include any introductory phrases, conversational fillers, or meta-commentary. Start directly with the summary content.

Product Name: {$product->name}
Description: {$product->description}
Price: {$product->price}";

        $parts = [['text' => $prompt]];

        // Attach up to 3 product images so Gemini can actually see the item
        $images = is_array($product->images) ? array_slice($product->images, 0, 3) : [];
        foreach ($images as $imageUrl) {
            $imageData = $this->fetchImageAsBase64($imageUrl);
            if ($imageData) {
                $parts[] = [
                    'inline_data' => [
                        'mime_type' => $imageData['mime'],
                        'data'      => $imageData['base64'],
                    ],
                ];
            }
        }

        $response = Http::timeout(30)->post(
            'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent?key=' . config('services.gemini.key'),
            ['contents' => [['parts' => $parts]]]
        );

        if ($response->status() === 429) {
            return response()->json(['message' => 'AI summary limit reached. Please try again in a minute.'], 429);
        }

        $content = data_get($response->json(), 'candidates.0.content.parts.0.text');

        if (!$content) {
            return response()->json(['message' => 'Gemini request failed.', 'response' => $response->json()], 500);
        }

        return response()->json(['summary' => trim($content)]);

    } catch (\Throwable $e) {
        return response()->json(['message' => $e->getMessage()], 500);
    }
}

private function fetchImageAsBase64(string $url): ?array
{
    try {
        $response = Http::timeout(10)->get($url);
        if ($response->failed()) return null;

        $contentType = $response->header('Content-Type') ?? 'image/jpeg';
        if (!str_starts_with($contentType, 'image/')) return null;

        return [
            'mime'   => $contentType,
            'base64' => base64_encode($response->body()),
        ];
    } catch (\Throwable) {
        return null;
    }
}

    /**
     * PUT /api/products/{product}/images  { images: [url, …] }
     * Saves which existing images are kept and in what order (first = cover).
     * This is what makes "remove photo" and "make cover" in ProductEdit actually persist.
     */
    public function syncImages(Request $request, Product $product): JsonResponse
    {
        abort_unless(Auth::id() === $product->seller_id, 403);
        $data = $request->validate(['images' => 'present|array|max:6', 'images.*' => 'string']);

        $current = $product->images ?? [];
        $byUrl   = [];
        foreach ($current as $key) {
            $byUrl[$this->storage->url($key)] = $key;
            $byUrl[$key] = $key;
        }

        $kept = [];
        foreach ($data['images'] as $u) {
            if (isset($byUrl[$u]) && !in_array($byUrl[$u], $kept, true)) $kept[] = $byUrl[$u];
        }

        $product->update(['images' => array_values($kept)]);

        return response()->json([
            'images'  => array_map(fn ($k) => $this->storage->url($k), $kept),
            'message' => 'Photos updated.',
        ]);
    }

    public function getImages(Product $product): JsonResponse
{
    if (Auth::id() !== $product->seller_id) {
        return response()->json(['message' => 'Unauthorized.'], 403);
    }

    $imageUrls = array_map(
        fn ($k) => $this->storage->url($k),
        $product->fresh()->images ?? []
    );

    return response()->json(['image_urls' => $imageUrls]);
}


}