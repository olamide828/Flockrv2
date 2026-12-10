<?php

namespace App\Http\Controllers;

use App\Support\Birthday;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Schema;

class BirthdayController extends Controller
{
    /** GET /api/birthday */
    public function show(): JsonResponse
    {
        if (!Birthday::enabled()) return response()->json(['enabled' => false]);
        $u = DB::table('users')->where('id', Auth::id())->first(['birth_month', 'birth_day', 'birth_year', 'birthday_public']);
        return response()->json([
            'enabled' => true,
            'month'   => $u->birth_month, 'day' => $u->birth_day, 'year' => $u->birth_year,
            'public'  => (bool) $u->birthday_public,
        ]);
    }

    /** PUT /api/birthday  { month, day, year?, public } — month+day together; send month=null to clear. */
    public function update(Request $request): JsonResponse
    {
        if (!Birthday::enabled()) return response()->json(['message' => 'Run the latest migration first.'], 409);

        $data = $request->validate([
            'month'  => 'nullable|integer|between:1,12',
            'day'    => 'nullable|integer|between:1,31|required_with:month',
            'year'   => 'nullable|integer|between:1900,' . now()->year,
            'public' => 'nullable|boolean',
        ]);
        $month = $data['month'] ?? null;
        $day   = $data['day'] ?? null;
        $year  = $data['year'] ?? null;

        if ($month && !checkdate((int) $month, (int) $day, 2000)) { // 2000 is a leap year, so 29 Feb is allowed
            return response()->json(['message' => 'That date does not exist.'], 422);
        }
        if ($year && $month && !checkdate((int) $month, (int) $day, (int) $year)) {
            return response()->json(['message' => 'That date does not exist in that year.'], 422);
        }
        if ($year && (now()->year - (int) $year) < 13) {
            return response()->json(['message' => 'Please check the year.'], 422);
        }

        $upd = ['birth_month' => $month, 'birth_day' => $month ? $day : null, 'birth_year' => $month ? $year : null, 'birthday_prompt_seen_at' => now()];
        if (array_key_exists('public', $data) && $data['public'] !== null) $upd['birthday_public'] = (bool) $data['public'];
        DB::table('users')->where('id', Auth::id())->update($upd);
        Cache::forget('birthdays:' . implode('-', array_slice(Birthday::today(), 0, 2)));

        return response()->json(['ok' => true]);
    }

    /** POST /api/birthday/skip — "Not now": never show the prompt again (they can still add it in Settings). */
    public function skip(): JsonResponse
    {
        if (Birthday::enabled()) DB::table('users')->where('id', Auth::id())->update(['birthday_prompt_seen_at' => now()]);
        return response()->json(['ok' => true]);
    }

    /** POST /api/birthday/seen — the birthday modal was shown, don't show it again this year. */
    public function seen(): JsonResponse
    {
        if (Birthday::enabled()) DB::table('users')->where('id', Auth::id())->update(['birthday_greeted_year' => now()->year]);
        return response()->json(['ok' => true]);
    }

    /**
     * GET /api/memories — story-style cards built from the person's own Flockr activity.
     * Every card is optional: if the data (or the table) is missing, the card is simply left out.
     */
    public function memories(): JsonResponse
    {
        $id = Auth::id();
        $u = DB::table('users')->where('id', $id)->first();
        $cards = [];
        $add = function (string $key, string $emoji, string $title, string $text, ?string $big = null, ?string $image = null) use (&$cards) {
            $cards[] = compact('key', 'emoji', 'title', 'text', 'big', 'image');
        };
        $safe = function (callable $fn) { try { $fn(); } catch (\Throwable $e) { Log::info('memories card skipped: ' . $e->getMessage()); } };
        $n = fn ($v) => number_format((int) $v);

        // Joined / anniversary
        $safe(function () use ($u, $add) {
            $joined = \Illuminate\Support\Carbon::parse($u->created_at);
            $years = $joined->diffInYears(now());
            $days = (int) $joined->diffInDays(now());
            if ($years >= 1) $add('joined', '🎉', 'Flockr family', "You joined on {$joined->format('j F Y')}. That's {$years} " . ($years === 1 ? 'year' : 'years') . ' with us.', "{$years}y");
            else $add('joined', '👋', 'Day one', "You joined on {$joined->format('j F Y')}. {$days} days and counting.", "{$days}d");
        });

        // Videos
        $safe(function () use ($id, $add, $n) {
            if (!Schema::hasTable('videos')) return;
            $q = DB::table('videos')->where('user_id', $id);
            if (Schema::hasColumn('videos', 'deleted_at')) $q->whereNull('deleted_at');
            $count = (clone $q)->count();
            if ($count < 1) return;
            $first = (clone $q)->orderBy('created_at')->first();
            $add('videos', '🎬', 'Your videos', "You've shared {$n($count)} " . ($count === 1 ? 'video' : 'videos') . '. Your first one was' . ($first->title ? " “" . mb_substr($first->title, 0, 60) . "”" : '') . ' on ' . \Illuminate\Support\Carbon::parse($first->created_at)->format('j M Y') . '.', (string) $count);

            if (Schema::hasColumn('videos', 'likes_count')) {
                $likes = (int) (clone $q)->sum('likes_count');
                if ($likes > 0) $add('likes', '❤️', 'Love received', "Your videos have collected {$n($likes)} " . ($likes === 1 ? 'like' : 'likes') . '.', $n($likes));
            }
            if (Schema::hasColumn('videos', 'views_count')) {
                $top = (clone $q)->orderByDesc('views_count')->first();
                if ($top && (int) $top->views_count > 0) $add('top_video', '🏆', 'Your top video', ($top->title ? "“" . mb_substr($top->title, 0, 60) . "” is" : 'Your most-watched video is') . " your most watched, with {$n($top->views_count)} views.", $n($top->views_count));
            }
        });

        // Followers
        $safe(function () use ($u, $add, $n) {
            $f = (int) ($u->followers_count ?? 0);
            if ($f > 0) $add('followers', '🫶', 'Your flock', "{$n($f)} " . ($f === 1 ? 'person follows' : 'people follow') . ' you.', $n($f));
        });

        // Shopping
        $safe(function () use ($id, $add, $n) {
            if (!Schema::hasTable('orders')) return;
            $done = ['paid', 'confirmed', 'processing', 'shipped', 'delivered'];
            $bought = DB::table('orders')->where('buyer_id', $id)->whereIn('status', $done)->count();
            if ($bought > 0) $add('bought', '🛍️', 'Shopping', "You've bought {$n($bought)} " . ($bought === 1 ? 'order' : 'orders') . ' on Flockr.', (string) $bought);
            $sold = DB::table('orders')->where('seller_id', $id)->whereIn('status', $done)->count();
            if ($sold > 0) $add('sold', '📦', 'Selling', "You've sold {$n($sold)} " . ($sold === 1 ? 'order' : 'orders') . '. Customers trust you.', (string) $sold);
        });
        $safe(function () use ($id, $add, $n) {
            if (!Schema::hasTable('products')) return;
            $q = DB::table('products')->where('seller_id', $id);
            if (Schema::hasColumn('products', 'deleted_at')) $q->whereNull('deleted_at');
            $count = (clone $q)->count();
            if ($count < 1) return;
            $first = (clone $q)->orderBy('created_at')->first();
            $add('products', '🏷️', 'Your shop', "You've listed {$n($count)} " . ($count === 1 ? 'product' : 'products') . '. The first was ' . mb_substr((string) $first->name, 0, 60) . '.', (string) $count);
        });

        // Community + stories
        $safe(function () use ($id, $add, $n) {
            foreach (['room_members', 'room_user'] as $t) {
                if (Schema::hasTable($t) && Schema::hasColumn($t, 'user_id')) {
                    $c = DB::table($t)->where('user_id', $id)->count();
                    if ($c > 0) $add('rooms', '💬', 'Community', "You're part of {$n($c)} " . ($c === 1 ? 'room' : 'rooms') . '.', (string) $c);
                    return;
                }
            }
        });
        $safe(function () use ($id, $add, $n) {
            if (!Schema::hasTable('stories')) return;
            $c = DB::table('stories')->where('user_id', $id)->count();
            if ($c > 0) $add('stories', '✨', 'Stories', "You've posted {$n($c)} " . ($c === 1 ? 'story' : 'stories') . '.', (string) $c);
        });

        return response()->json(['cards' => $cards]);
    }
}
