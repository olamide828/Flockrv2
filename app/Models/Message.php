<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;

class Message extends Model
{
    protected $fillable = ['conversation_id', 'sender_id', 'body', 'read_at', 'media_path', 'media_type', 'reply_to_id', 'is_deleted', 'client_id', 'suggested_product_ids', 'shared_type', 'shared_id', 'audio_duration', 'waveform'];

    protected $casts = ['read_at' => 'datetime', 'edited_at' => 'datetime', 'delivered_at' => 'datetime', 'is_deleted' => 'boolean', 'suggested_product_ids' => 'array', 'waveform' => 'array'];

    // Chirp's product suggestions travel with the message everywhere it is serialised (API, realtime), already shaped for <ProductCard>
    protected $appends = ['suggested_products', 'shared'];

    public function conversation(): BelongsTo { return $this->belongsTo(Conversation::class); }
    public function sender(): BelongsTo       { return $this->belongsTo(User::class, 'sender_id'); }
    public function replyTo(): BelongsTo      { return $this->belongsTo(Message::class, 'reply_to_id'); }

    /** The video / community post that was shared in this message, shaped for the chat card (null for ordinary messages). */
    public function getSharedAttribute(): ?array
    {
        if (!$this->shared_type || !$this->shared_id) return null;
        if ($this->is_deleted) return null;
        $cache = request()->attributes->get('shared_cache', []);
        $key = $this->shared_type . ':' . $this->shared_id;
        if (array_key_exists($key, $cache)) return $cache[$key];

        $out = null;
        if ($this->shared_type === 'video') {
            $v = Video::with('user:id,name,username,avatar')->find($this->shared_id);
            if ($v) $out = ['type' => 'video', 'id' => $v->id, 'ulid' => $v->ulid, 'title' => $v->title, 'thumbnail' => $v->thumbnail_url_full,
                'owner' => $v->user ? ['name' => $v->user->name, 'username' => $v->user->username, 'avatar_url' => $v->user->avatar_url] : null,
                'url' => '/@' . ($v->user?->username ?? 'user') . '/video/' . $v->ulid, 'available' => $v->status === 'active' || $v->status === null];
        } elseif ($this->shared_type === 'post') {
            $p = Post::with(['user:id,name,username,avatar', 'media'])->find($this->shared_id);
            if ($p) { $m = $p->media->first(); $out = ['type' => 'post', 'id' => $p->id, 'title' => mb_substr((string) $p->content, 0, 140),
                'thumbnail' => $m ? ($m->thumbnail_url ?? (($m->media_type ?? '') !== 'video' ? ($m->media_url ?? null) : null)) : (($p->media_type ?? '') !== 'video' ? ($p->media_url ?? null) : ($p->thumbnail_url ?? null)),
                'owner' => $p->user ? ['name' => $p->user->name, 'username' => $p->user->username, 'avatar_url' => $p->user->avatar_url] : null,
                'url' => '/community/posts/' . $p->id, 'available' => true]; }
        } elseif ($this->shared_type === 'product') {
            $pr = Product::with('seller:id,name,username,avatar')->find($this->shared_id);
            if ($pr && $pr->seller) $out = ['type' => 'product', 'id' => $pr->id, 'title' => $pr->name, 'subtitle' => '₦' . number_format((float) $pr->price), 'thumbnail' => $pr->primary_image,
                'owner' => ['name' => $pr->seller->name, 'username' => $pr->seller->username, 'avatar_url' => $pr->seller->avatar_url],
                'url' => '/@' . $pr->seller->username . '/products/' . $pr->slug, 'available' => $pr->status === 'active'];
        } elseif ($this->shared_type === 'profile') {
            $u = User::find($this->shared_id);
            if ($u) $out = ['type' => 'profile', 'id' => $u->id, 'title' => $u->name, 'subtitle' => '@' . $u->username, 'thumbnail' => $u->avatar_url, 'owner' => null, 'url' => '/@' . $u->username, 'available' => (bool) $u->is_active];
        } elseif ($this->shared_type === 'room') {
            $r = \App\Models\Room::find($this->shared_id);
            if ($r) $out = ['type' => 'room', 'id' => $r->id, 'title' => $r->name ?? 'Community room', 'subtitle' => 'Community room', 'thumbnail' => $r->avatar_url ?: null, 'owner' => null,
                'url' => '/community?invite=' . ($r->invite_code ?? ''), 'available' => true];
        } elseif ($this->shared_type === 'sound') {
            $sd = \App\Models\Sound::find($this->shared_id);
            if ($sd) $out = ['type' => 'sound', 'id' => $sd->id, 'title' => $sd->title, 'subtitle' => $sd->artist, 'thumbnail' => $sd->cover_url ?? null, 'owner' => null, 'url' => $sd->path ?? ('/sound/' . $sd->id), 'available' => true];
        } elseif ($this->shared_type === 'comment') {
            $cm = \App\Models\Comment::with('user:id,name,username,avatar')->find($this->shared_id);
            $vd = $cm ? Video::with('user:id,name,username')->find($cm->video_id) : null;
            if ($cm && $vd) $out = ['type' => 'comment', 'id' => $cm->id, 'title' => mb_substr((string) $cm->body, 0, 140), 'subtitle' => 'Comment', 'thumbnail' => $vd->thumbnail_url_full,
                'owner' => $cm->user ? ['name' => $cm->user->name, 'username' => $cm->user->username, 'avatar_url' => $cm->user->avatar_url] : null,
                'url' => '/@' . ($vd->user?->username ?? 'user') . '/video/' . $vd->ulid, 'available' => true];
        } elseif ($this->shared_type === 'story') {
            $st = DB::table('stories')->where('id', $this->shared_id)->first();
            $su = $st ? User::find($st->user_id) : null;
            if ($st && $su) {
                $thumb = $st->media_path && $st->media_type === 'image' ? app(\App\Services\StorageService::class)->url($st->media_path) : null;
                $out = ['type' => 'story', 'id' => $st->id, 'title' => $st->caption ? mb_substr($st->caption, 0, 100) : 'Story', 'subtitle' => 'Story', 'thumbnail' => $thumb, 'bg' => $st->bg_color,
                    'owner' => ['name' => $su->name, 'username' => $su->username, 'avatar_url' => $su->avatar_url], 'url' => '/@' . $su->username . '?story=' . $st->id, 'available' => $st->expires_at > now()];
            }
        }
        $out = $out ?: ['type' => $this->shared_type, 'available' => false];
        $cache[$key] = $out;
        request()->attributes->set('shared_cache', $cache);
        return $out;
    }

    public function getSuggestedProductsAttribute($value)
    {
        if ($value !== null) return $value;                      // already filled in by a controller (batched)
        // Safe when the message was loaded with a column list (or before the migration): no column = no products.
        if (!array_key_exists('suggested_product_ids', $this->attributes)) return [];
        $ids = $this->suggested_product_ids;
        if (empty($ids)) return [];
        return static::productsFor($ids);
    }

    /** Products with the seller attached (ProductCard renders nothing without the seller) and the viewer's saved flag. */
    public static function productsFor(array $ids)
    {
        $products = Product::whereIn('id', $ids)
            ->with(['seller' => fn ($q) => $q->select('id', 'name', 'username', 'avatar', 'is_verified')->withActiveSubscriptionFlag()])
            ->get()->filter(fn ($p) => $p->seller?->username)->values();
        $saved = Auth::id() && $products->isNotEmpty()
            ? DB::table('product_saves')->where('user_id', Auth::id())->whereIn('product_id', $products->pluck('id'))->pluck('product_id')->flip()->all()
            : [];
        $products->each(fn ($p) => $p->is_saved = isset($saved[$p->id]));
        return $products;
    }

    /** One query for a whole list of messages instead of one per message. */
    public static function fillProducts($messages): void
    {
        $ids = collect($messages)->flatMap(fn ($m) => array_key_exists('suggested_product_ids', $m->getAttributes()) ? (array) ($m->suggested_product_ids ?? []) : [])->unique()->values()->all();
        if (!$ids) return;
        $byId = static::productsFor($ids)->keyBy('id');
        foreach ($messages as $m) {
            $mine = collect(array_key_exists('suggested_product_ids', $m->getAttributes()) ? (array) ($m->suggested_product_ids ?? []) : [])->map(fn ($id) => $byId->get($id))->filter()->values();
            $m->setAttribute('suggested_products', $mine);
        }
    }
}
