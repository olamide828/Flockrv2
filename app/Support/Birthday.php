<?php

namespace App\Support;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/** Small helpers shared by the birthday controller, the daily command and the page props. */
class Birthday
{
    public static function enabled(): bool
    {
        return Cache::remember('schema:birthday', 300, fn () => Schema::hasColumn('users', 'birth_month'));
    }

    /** "Today" follows the app timezone (config app.timezone). */
    public static function today(): array
    {
        $n = now();
        return [(int) $n->month, (int) $n->day, (int) $n->year];
    }

    /** Ids of users whose birthday is today and who let others see it (cached for a few minutes). */
    public static function todayIds(): array
    {
        if (!self::enabled()) return [];
        [$m, $d] = self::today();
        return Cache::remember("birthdays:{$m}-{$d}", 600, function () use ($m, $d) {
            $q = DB::table('users')->where('birth_month', $m)->where('birth_day', $d)->where('birthday_public', true);
            // 29 Feb people celebrate on 28 Feb in non-leap years
            if ($m === 2 && $d === 28 && !now()->isLeapYear()) $q->orWhere(fn ($x) => $x->where('birth_month', 2)->where('birth_day', 29)->where('birthday_public', true));
            return $q->limit(500)->pluck('id')->map(fn ($i) => (int) $i)->all();
        });
    }

    public static function isToday(?int $month, ?int $day): bool
    {
        if (!$month || !$day) return false;
        [$m, $d] = self::today();
        if ($month === $m && $day === $d) return true;
        return $month === 2 && $day === 29 && $m === 2 && $d === 28 && !now()->isLeapYear();
    }
}
