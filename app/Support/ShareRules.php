<?php

namespace App\Support;

use App\Models\UserBlock;
use Illuminate\Support\Facades\DB;

/**
 * Who may send a shared post to whom. Anti-spam rule:
 *   you can send a post to someone only if they follow you back (so you are friends)
 *   OR the two of you have already exchanged at least one message (either of you).
 * Blocked either way = never.
 */
class ShareRules
{
    public static function blockedEitherWay(int $me, int $them): bool
    {
        return UserBlock::where(fn ($q) => $q->where('blocker_id', $me)->where('blocked_id', $them))
            ->orWhere(fn ($q) => $q->where('blocker_id', $them)->where('blocked_id', $me))
            ->exists();
    }

    /** @return array{0:bool,1:?string} [allowed, reason-if-not] */
    public static function canSend(int $me, int $them): array
    {
        if ($me === $them) return [false, 'self'];
        if (self::blockedEitherWay($me, $them)) return [false, 'blocked'];

        $theyFollowMe = DB::table('follows')->where('follower_id', $them)->where('following_id', $me)->exists();
        if ($theyFollowMe) return [true, null];

        $talked = DB::table('messages')
            ->join('conversation_user as a', 'a.conversation_id', '=', 'messages.conversation_id')
            ->join('conversation_user as b', 'b.conversation_id', '=', 'messages.conversation_id')
            ->where('a.user_id', $me)->where('b.user_id', $them)
            ->where(fn ($q) => $q->where('messages.sender_id', $me)->orWhere('messages.sender_id', $them))
            ->whereNull('messages.shared_type')            // a post you pushed on them doesn't count as "talking"
            ->exists();

        return $talked ? [true, null] : [false, 'not_friends'];
    }
}
