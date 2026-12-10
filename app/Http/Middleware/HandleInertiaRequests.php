<?php

namespace App\Http\Middleware;

use App\Models\Message;
use Illuminate\Http\Request;
use Inertia\Middleware;
use Illuminate\Support\Facades\Cache;

class HandleInertiaRequests extends Middleware
{
    protected $rootView = 'app';

    public function version(Request $request): ?string
    {
        return parent::version($request);
    }

    /**
     * Shared props available on every Inertia page.
     * Adding bank fields here means after updateBank() redirects back,
     * the frontend immediately sees the updated auth.user with the new
     * bank details — so the ATM card renders without a manual page refresh.
     */
    public function share(Request $request): array
    {
        if ($request->user()) {
            $request->user()->updateQuietly(['last_seen_at' => now()]);
        }
        $user = $request->user();

        return array_merge(parent::share($request), [
            'auth' => [

                'user' => $user ? [
                    'id' => $user->id,
                    'name' => $user->name,
                    'username' => $user->username,
                    'email' => $user->email,
                    'phone' => $user->phone,
                    'role' => $user->role,
                    'bio' => $user->bio,
                    'location' => $user->location,
                    'avatar_url' => $user->avatar_url, 
                    'is_verified' => $user->is_verified,
                    'verification_type' => $user->verification_type,
                    'is_subscriber' => $user->hasActiveSubscription(),
                    'chat_theme' => $user->chat_theme ?? 'off',
                    'email_verified_at' => $user->email_verified_at,
                    'name_changeable_at' => $user->name_changeable_at,
                    'username_changeable_at' => $user->username_changeable_at,
                    'is_active' => $user->is_active,
                    'followers_count' => $user->followers_count ?? 0,
                    'following_count' => $user->following_count ?? 0,
                    'total_sales' => $user->total_sales ?? 0,
                    'wallet_balance' => $user->wallet_balance, 
                    'notification_preferences' => $user->notification_preferences ?? [],
                    // People who sent me something I haven't read — only chats that actually show in my inbox
                    // (not archived, not deleted-by-me, not already-removed messages), so the badge can't get stuck.
                    'unread_messages' => $user
                        ? (int) \Illuminate\Support\Facades\DB::table('messages')
                            ->join('conversation_user as cu', function ($j) use ($user) {
                                $j->on('cu.conversation_id', '=', 'messages.conversation_id')->where('cu.user_id', '=', $user->id);
                            })
                            ->whereNull('messages.read_at')
                            ->where('messages.sender_id', '!=', $user->id)
                            ->whereNull('cu.archived_at')
                            ->where(fn ($q) => $q->whereNull('cu.cleared_at')->orWhereColumn('messages.created_at', '>', 'cu.cleared_at'))
                            ->where(fn ($q) => $q->whereNull('messages.is_deleted')->orWhere('messages.is_deleted', false))
                            ->distinct()
                            ->count('messages.sender_id')
                        : 0,


                    // Bank / payout fields — required for ATM card display
                    'paystack_subaccount_code' => $user->paystack_subaccount_code,
                    'paystack_recipient_code' => $user->paystack_recipient_code,
                    'bank_name' => $user->bank_name,
                    'bank_code' => $user->bank_code,
                    'account_name' => $user->account_name,
                    'account_last4' => $user->account_last4,
                    // Never expose full account_number to frontend
                ] : null,
            ],
            // Birthdays: ids to decorate with 🎂, plus this user's own prompt/greeting state
            'birthdayIds' => (function () { try { return \App\Support\Birthday::todayIds(); } catch (\Throwable) { return []; } })(),
            'birthday' => (function () use ($user) {
                if (!$user) return null;
                try {
                    if (!\App\Support\Birthday::enabled()) return null;
                    $r = \Illuminate\Support\Facades\DB::table('users')->where('id', $user->id)->first(['birth_month', 'birth_day', 'birthday_greeted_year', 'birthday_prompt_seen_at', 'created_at']);
                    $today = \App\Support\Birthday::isToday($r->birth_month ? (int) $r->birth_month : null, $r->birth_day ? (int) $r->birth_day : null);
                    return [
                        'month' => $r->birth_month, 'day' => $r->birth_day,
                        'greet' => $today && (int) $r->birthday_greeted_year !== now()->year,
                        // ask once, a day after they joined, and never again once skipped or answered
                        'prompt' => !$r->birth_month && !$r->birthday_prompt_seen_at && \Illuminate\Support\Carbon::parse($r->created_at)->lt(now()->subDay()),
                    ];
                } catch (\Throwable) { return null; }
            })(),
            // Seller owes money after a refund of an already-released sale (negative wallet)
            'owed' => (function () use ($user) {
                if (!$user || $user->role !== 'seller') return 0;
                try { return round(-min(0, app(\App\Services\WalletService::class)->balance($user->id)), 2); } catch (\Throwable) { return 0; }
            })(),
            'flash' => [
                'success' => $request->session()->get('success'),
                'error' => $request->session()->get('error'),
                'subscription' => $request->session()->get('subscription'),
            ],
            'chirp' => Cache::remember('chirp_public_info', 3600, function () {
             $c = \App\Models\User::where('is_flockr_support', true)->first();
            return $c ? ['id' => $c->id, 'name' => $c->name, 'avatar_url' => $c->avatar_url] : null;
            }),
        ]);
    }
}