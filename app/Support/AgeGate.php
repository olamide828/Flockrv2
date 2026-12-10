<?php

namespace App\Support;

use App\Models\Category;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

/** One place that decides "should this viewer see mature stuff?", and how to hide it from a query. */
class AgeGate
{
    private static array $ageCache = [];

    /** Viewer's age, or null if unknown (no account, or no birth date yet). */
    public static function age(): ?int
    {
        $u = Auth::user();
        if (!$u) return null;
        if (array_key_exists($u->id, self::$ageCache)) return self::$ageCache[$u->id];
        $a = $u->getAttributes();
        $age = null;
        if (!empty($a['birth_year']) && !empty($a['birth_month']) && !empty($a['birth_day'])) {
            try { $age = Carbon::create((int) $a['birth_year'], (int) $a['birth_month'], (int) $a['birth_day'])->age; } catch (\Throwable) {}
        }
        return self::$ageCache[$u->id] = $age;
    }

    /** True when mature content must be hidden from the current viewer. Console jobs and admins are never restricted. */
    public static function restricted(): bool
    {
        if (app()->runningInConsole()) return false;
        $u = Auth::user();
        if ($u && ($u->role ?? null) === 'admin') return false;
        if (!$u && !config('age.guests_restricted', true)) return false;
        $age = self::age();
        return $age === null || $age < (int) config('age.adult_age', 18);
    }

    /** Postgres regex that matches any restricted word as a whole word. */
    public static function regex(): string
    {
        $w = array_map(fn ($k) => preg_quote($k, '/'), config('age.keywords', []));
        return '\y(' . implode('|', $w) . ')\y';
    }

    public static function categoryIds(): array
    {
        if (DB::connection()->getDriverName() !== 'pgsql') return [];
        return Cache::remember('age:restricted_categories', 600, fn () =>
            Category::whereRaw('name ~* ?', [self::regex()])->pluck('id')->all());
    }

    /** Hide restricted products from a Product query (also works inside a subquery with an alias). */
    public static function hideProducts($q, string $t = 'products')
    {
        if (!self::restricted()) return $q;
        $ids = self::categoryIds();
        if ($ids) $q->where(fn ($w) => $w->whereNull("$t.category_id")->orWhereNotIn("$t.category_id", $ids));
        if (DB::connection()->getDriverName() === 'pgsql') {
            $q->whereRaw("($t.name || ' ' || coalesce($t.description, '')) !~* ?", [self::regex()]);
        }
        return $q;
    }

    /** Hide mature videos: restricted wording, restricted AI category, or a restricted product attached. */
    public static function hideVideos($q)
    {
        if (!self::restricted()) return $q;
        $ids = self::categoryIds();
        if ($ids) $q->where(fn ($w) => $w->whereNull('videos.ai_category_id')->orWhereNotIn('videos.ai_category_id', $ids));
        if (DB::connection()->getDriverName() === 'pgsql') {
            $q->whereRaw("(coalesce(videos.title,'') || ' ' || coalesce(videos.description,'')) !~* ?", [self::regex()]);
            $q->whereNotExists(function ($s) {
                $s->from('video_products as avp')->join('products as ap', 'ap.id', '=', 'avp.product_id')->whereColumn('avp.video_id', 'videos.id');
                $s->where(function ($r) {
                    $ids = self::categoryIds();
                    $r->whereRaw("(ap.name || ' ' || coalesce(ap.description, '')) ~* ?", [self::regex()]);
                    if ($ids) $r->orWhereIn('ap.category_id', $ids);
                });
            });
        }
        return $q;
    }

    /** Is this single product okay for the current viewer? (used on product pages) */
    public static function productAllowed($product): bool
    {
        if (!self::restricted()) return true;
        $text = ($product->name ?? '') . ' ' . ($product->description ?? '');
        if (preg_match('/' . str_replace('\y', '\b', self::regex()) . '/i', $text)) return false;
        return !in_array($product->category_id, self::categoryIds(), true);
    }
}
