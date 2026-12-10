<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Product extends Model
{
    use HasFactory, SoftDeletes;

    protected $fillable = [
        'seller_id',
        'category_id',
        'name',
        'slug',
        'description',
        'ai_description',
        'price',
        'seller_price',
        'compare_price',
        'stock_quantity',
        'restocked_at',
        'status',
        'condition',
        'images',
        'tags',
        'attributes',
        'ships_nationwide',
        'shipping_fee',
        'location',
        'saves_count',
        'views_count',
        'orders_count',
        'is_for_sale',
        'is_in_stock',
        'avg_rating',
'total_reviews',
    ];

    protected $casts = [
        'images'           => 'array',
        'tags'             => 'array',
        'attributes'       => 'array',
        'ships_nationwide' => 'boolean',
        'is_in_stock'      => 'boolean',
        'restocked_at'     => 'datetime',
        'price'            => 'decimal:2',
        'seller_price'     => 'decimal:2', 
        'compare_price'    => 'decimal:2',
        'shipping_fee'     => 'decimal:2',
    ];


    protected $appends = ['primary_image', 'is_in_stock', 'discount_percent', 'image_urls', 'event_price', 'active_event', 'event_discount_percent', 'just_restocked'];

    // ─── Relationships ────────────────────────────────────────────────────────

    public function seller(): BelongsTo
    {
        return $this->belongsTo(User::class, 'seller_id');
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(Category::class);
    }

    public function orderItems(): HasMany
    {
        return $this->hasMany(OrderItem::class);
    }

    public function orders(): BelongsToMany
    {
        return $this->belongsToMany(Order::class, 'order_items');
    }

    public function savedByUsers(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'product_saves')->withTimestamps();
    }

    public function videos(): BelongsToMany
    {
        return $this->belongsToMany(Video::class, 'video_products')
            ->withPivot(['pin_x', 'pin_y', 'pin_timestamp', 'sort_order'])
            ->withTimestamps();
    }

    // ─── Scopes ───────────────────────────────────────────────────────────────

    public function scopeActive($query)
{
    \App\Support\AgeGate::hideProducts($query);   // minors / unknown age: no firearms, adult, alcohol, tobacco…
    return $query->where('products.status', 'active')
        ->whereNotIn('products.seller_id', function ($q) {
            $q->select('id')->from('users')->where(function ($w) {
                $w->where('is_active', false)->orWhereNotNull('deleted_at');
            });
        });
}

    public function scopeInStock($query)
    {
        return $query->where('stock_quantity', '>', 0);
    }

    // ─── URL builder ─────────────────────────────────────────────────────────

    /**
     * Build a full URL from a storage key.
     * Works for both local (public disk) and R2/S3.
     */
    private function storageUrl(?string $path): ?string
    {
        if (!$path) return null;

        // Already a full URL — return as-is
        if (str_starts_with($path, 'http')) return $path;

        $disk = config('filesystems.default', 'public');

        // For R2/S3 — use the configured URL
        $base = config("filesystems.disks.{$disk}.url");

        // For local public disk — use app URL + /storage
        if (!$base) {
            $base = rtrim(config('app.url'), '/') . '/storage';
        }

        return rtrim($base, '/') . '/' . ltrim($path, '/');
    }

    // ─── Accessors ────────────────────────────────────────────────────────────

    /**
     * First image as full URL.
     * Safe in $appends: $this->images returns [] when not selected.
     */
    public function getPrimaryImageAttribute(): ?string
    {
        try {
            $images = $this->getAttributes()['images'] ?? null;
            $images = is_string($images) ? json_decode($images, true) : $images;
            if (empty($images) || !is_array($images)) return null;
            return $this->storageUrl($images[0]);
        } catch (\Throwable) {
            return null;
        }
    }

    /**
     * All images as full URLs.
     * Used by ProductShow to display the image gallery.
     */
    public function getImageUrlsAttribute(): array
    {
        try {
            $images = $this->getAttributes()['images'] ?? null;
            $images = is_string($images) ? json_decode($images, true) : $images;
            if (empty($images) || !is_array($images)) return [];
            return array_values(array_filter(array_map(
                fn($img) => $this->storageUrl($img),
                $images
            )));
        } catch (\Throwable) {
            return [];
        }
    }

    /**
     * Discount percent.
     * Guarded against partial selects.
     */
    public function getDiscountPercentAttribute(): ?int
    {
        try {
            $compare = (float) ($this->getAttributes()['compare_price'] ?? 0);
            $price   = (float) ($this->getAttributes()['price']         ?? 0);
            if (!$compare || !$price || $compare <= $price) return null;
            return (int) round((($compare - $price) / $compare) * 100);
        } catch (\Throwable) {
            return null;
        }
    }

    /**
     * In-stock flag.
     * MUST be in $appends so ProductCard.jsx always receives it.
     * Guarded against partial selects.
     */
    public function getIsInStockAttribute(): bool
    {
        try {
            return ((int) ($this->getAttributes()['stock_quantity'] ?? 0)) > 0;
        } catch (\Throwable) {
            return false;
        }
    }

    /** True for 3 days after a sold-out product was restocked (drives the "Restocked" badge). */
    public function getJustRestockedAttribute(): bool
    {
        $at = $this->getAttributes()['restocked_at'] ?? null;
        if (!$at) return false;
        return (int) ($this->getAttributes()['stock_quantity'] ?? 0) > 0
            && \Illuminate\Support\Carbon::parse($at)->gt(now()->subDays(3));
    }

    // Add to Product.php relationships:

public function skus(): HasMany
{
    return $this->hasMany(ProductSku::class)->where('is_active', true)->orderBy('id');
}

public function allSkus(): HasMany
{
    return $this->hasMany(ProductSku::class)->orderBy('id');
}

/**
 * Whether this product uses SKU-based variants.
 * True when at least one active SKU exists.
 */
public function getHasSkusAttribute(): bool
{
    try {
        return $this->skus()->exists();
    } catch (\Throwable) {
        return false;
    }
}

public function getActiveEventAttribute()
{
    $sellerId = $this->getAttributes()['seller_id'] ?? null;
    if (!$sellerId) return null;

    // One query per seller per request (was 3 queries per product: event_price, active_event, event_discount_percent).
    // Stored on the Request object so it is never shared between requests under Octane.
    $bag   = request()->attributes;
    $cache = $bag->get('product_active_events', []);
    if (!array_key_exists($sellerId, $cache)) {
        $cache[$sellerId] = Event::currentlyActive()
            ->whereHas('participants', fn($q) => $q->where('seller_id', $sellerId))
            ->with(['participants' => fn($q) => $q->where('seller_id', $sellerId)])
            ->orderBy('ends_at')
            ->first();
        $bag->set('product_active_events', $cache);
    }
    return $cache[$sellerId];
}

public function getEventPriceAttribute(): ?float
{
    $event = $this->active_event;
    if (!$event) return null;

    $discount = $event->participants->first()?->discount_percent;
    if (!$discount) return null;

    return round($this->price * (1 - $discount / 100), 2);
}

public function getEventDiscountPercentAttribute(): ?int
{
    return $this->active_event?->participants->first()?->discount_percent;
}

}