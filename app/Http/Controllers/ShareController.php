<?php

namespace App\Http\Controllers;

use App\Models\Conversation;
use App\Models\Message;
use App\Models\Post;
use App\Models\User;
use App\Models\Video;
use App\Support\ShareRules;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;

/** Share sheet backend: who to suggest, search, send a video / community post to chats or to my story, and count the share. */
class ShareController extends Controller
{
    private const PERSON = 'id,name,username,avatar,is_verified';

    private function person(User $u, ?array $can = null): array
    {
        return [
            'id' => $u->id, 'name' => $u->name, 'username' => $u->username,
            'avatar_url' => $u->avatar_url, 'is_verified' => (bool) $u->is_verified,
            'can_send' => $can ? $can[0] : true, 'blocked_reason' => $can ? $can[1] : null,
        ];
    }

    /** First ~20 suggestions: recent chats first, then people I follow. Each says whether I may send to them. */
    public function suggestions(): JsonResponse
    {
        $me = Auth::id();

        $recentIds = DB::table('conversation_user as mine')
            ->join('conversation_user as theirs', fn ($j) => $j->on('theirs.conversation_id', '=', 'mine.conversation_id')->where('theirs.user_id', '!=', $me))
            ->join('conversations as c', 'c.id', '=', 'mine.conversation_id')
            ->where('mine.user_id', $me)
            ->whereExists(fn ($q) => $q->select(DB::raw(1))->from('messages')->whereColumn('messages.conversation_id', 'c.id'))
            ->orderByDesc('c.updated_at')->limit(30)->pluck('theirs.user_id')->all();

        $followingIds = DB::table('follows')->where('follower_id', $me)->orderByDesc('created_at')->limit(60)->pluck('following_id')->all();

        $ids = collect($recentIds)->merge($followingIds)->unique()->values()->take(20)->all();
        $users = User::whereIn('id', $ids)->where('is_active', true)->where('is_flockr_support', false)->select(explode(',', self::PERSON))->get()->keyBy('id');

        $people = [];
        foreach ($ids as $id) {
            if (!$users->has($id)) continue;
            $can = ShareRules::canSend($me, (int) $id);
            if ($can[1] === 'blocked') continue;
            $people[] = $this->person($users[$id], $can);
        }
        return response()->json(['me' => $this->person(Auth::user()), 'people' => $people]);
    }

    /** Search among people I follow, people who follow me and my chat partners. */
    public function search(Request $request): JsonResponse
    {
        $me = Auth::id();
        $q = trim((string) $request->query('q', ''));
        if (mb_strlen($q) < 1) return response()->json($this->suggestions()->getData(true)['people'] ?? []);
        $like = '%' . str_replace(['%', '_'], ['\%', '\_'], mb_strtolower($q)) . '%';

        $pool = collect(DB::table('follows')->where('follower_id', $me)->pluck('following_id'))
            ->merge(DB::table('follows')->where('following_id', $me)->pluck('follower_id'))
            ->merge(DB::table('conversation_user as mine')
                ->join('conversation_user as t', fn ($j) => $j->on('t.conversation_id', '=', 'mine.conversation_id')->where('t.user_id', '!=', $me))
                ->where('mine.user_id', $me)->pluck('t.user_id'))
            ->unique()->values()->all();
        if (!$pool) return response()->json([]);

        $users = User::whereIn('id', $pool)->where('is_active', true)->where('is_flockr_support', false)
            ->where(fn ($w) => $w->whereRaw('LOWER(name) LIKE ?', [$like])->orWhereRaw('LOWER(username) LIKE ?', [$like]))
            ->select(explode(',', self::PERSON))->limit(25)->get();

        return response()->json($users->map(function ($u) use ($me) {
            $can = ShareRules::canSend($me, $u->id);
            return $can[1] === 'blocked' ? null : $this->person($u, $can);
        })->filter()->values());
    }

    /** What each shareable thing is called in "Can't share this ___". */
    public const TYPES = ['video' => 'video', 'post' => 'post', 'product' => 'product', 'profile' => 'profile', 'room' => 'room', 'sound' => 'sound', 'comment' => 'comment', 'story' => 'story'];

    private function cant(string $type): string
    {
        return "Can't share this " . (self::TYPES[$type] ?? 'item') . '.';
    }

    /** POST /api/share/send  { type, id, user_ids: [], note? } */
    public function send(Request $request): JsonResponse
    {
        $data = $request->validate([
            'type'       => 'required|in:' . implode(',', array_keys(self::TYPES)),
            'id'         => 'required',
            'user_ids'   => 'required|array|min:1|max:10',
            'user_ids.*' => 'integer|exists:users,id',
            'note'       => 'nullable|string|max:300',
        ]);
        $me = Auth::user();
        $item = $this->resolve($data['type'], $data['id']);
        if (!$item) return response()->json(['message' => 'That ' . self::TYPES[$data['type']] . ' is not available.'], 404);

        if ($restriction = \App\Support\ChatRestriction::active($me->id, 'dm')) {
            return response()->json(['message' => $this->cant($data['type']), 'detail' => \App\Support\ChatRestriction::message($restriction), 'chat_restricted' => true], 403);
        }

        $sent = []; $failed = [];
        foreach (array_unique($data['user_ids']) as $uid) {
            [$ok, $why] = ShareRules::canSend($me->id, (int) $uid);
            if (!$ok) { $failed[] = ['user_id' => $uid, 'reason' => $why]; continue; }
            $this->deliver($me, (int) $uid, $data['type'], $this->idOf($data['type'], $item), trim((string) ($data['note'] ?? '')));
            $this->recordShare($me->id, $data['type'], $item, 'chat', (int) $uid);
            $sent[] = $uid;
        }
        if (!$sent && $failed) {
            return response()->json(['message' => $this->cant($data['type']), 'failed' => $failed, 'sent' => []], 403);
        }
        return response()->json(['sent' => $sent, 'failed' => $failed, 'shares_count' => $this->countOf($item)]);
    }

    /** Put a message (shared card or story reply) into the chat with $uid, create the chat if needed, and ping them. */
    public function deliver(User $me, int $uid, string $type, $sharedId, string $body = ''): Message
    {
        $conv = $me->conversations()->whereHas('participants', fn ($q) => $q->where('users.id', $uid))->first();
        if (!$conv) {
            $conv = Conversation::create();
            $conv->participants()->attach([$me->id, $uid]);
        }
        $msg = $conv->messages()->create([
            'sender_id' => $me->id, 'body' => $body, 'shared_type' => $type, 'shared_id' => $sharedId,
        ]);
        $recipient = User::find($uid);
        if ($recipient && $recipient->is_online) $msg->forceFill(['delivered_at' => now()])->save();
        $conv->touch();
        $msg->load('sender:id,name,username,avatar,is_verified');
        try { broadcast(new \App\Events\MessageSent($msg, $conv))->toOthers(); } catch (\Throwable) {}
        try { if ($recipient) broadcast(new \App\Events\NewMessageToast($msg, $recipient, $conv->id)); } catch (\Throwable) {}
        return $msg;
    }

    /** POST /api/share/story { type, id, caption?, overlays?, product_ids?, bg_color? } — someone's video / post / story on MY story */
    public function toStory(Request $request): JsonResponse
    {
        $data = $request->validate(['type' => 'required|in:video,post', 'id' => 'required']);
        $item = $this->resolve($data['type'], $data['id']);
        if (!$item) return response()->json(['message' => 'That ' . $data['type'] . ' is not available.'], 404);

        $me = Auth::id();
        $kind = $data['type'] === 'video' ? 'video_ref' : 'post_ref';
        $dupe = DB::table('stories')->where('user_id', $me)->where('kind', $kind)->where('ref_id', $item->id)->where('expires_at', '>', now())->exists();
        if (!$dupe) {
            $row = [
                'user_id' => $me, 'kind' => $kind, 'ref_id' => $item->id,
                'caption' => mb_substr((string) $request->input('caption', ''), 0, 1000) ?: null,
                'bg_color' => $request->input('bg_color') && preg_match('/^#[0-9a-fA-F]{6}$/', $request->input('bg_color')) ? $request->input('bg_color') : null,
                'expires_at' => now()->addDay(), 'created_at' => now(), 'updated_at' => now(),
            ];
            if (\Illuminate\Support\Facades\Schema::hasColumn('stories', 'overlays')) {
                $row['overlays'] = $request->filled('overlays') ? StoryController::cleanOverlays($request->input('overlays')) : null;
                $row['product_ids'] = $request->filled('product_ids') ? StoryController::cleanProducts($request->input('product_ids'), $me) : null;
            }
            DB::table('stories')->insert($row);
        }
        $this->recordShare($me, $data['type'], $item, 'story', null);
        return response()->json(['ok' => true, 'already' => $dupe, 'shares_count' => $this->countOf($item)]);
    }

    /** POST /api/share/external { type, id } — copy link / WhatsApp / etc. still counts as a share */
    public function external(Request $request): JsonResponse
    {
        $data = $request->validate(['type' => 'required|in:' . implode(',', array_keys(self::TYPES)), 'id' => 'required']);
        $item = $this->resolve($data['type'], $data['id']);
        if (!$item) return response()->json(['ok' => false], 404);
        $this->recordShare(Auth::id(), $data['type'], $item, 'external', null);
        return response()->json(['ok' => true, 'shares_count' => $this->countOf($item)]);
    }

    private function resolve(string $type, $id)
    {
        return match ($type) {
            'video'   => Video::where('ulid', (string) $id)->orWhere(fn ($q) => is_numeric($id) ? $q->where('id', (int) $id) : $q->whereRaw('1=0'))->first(),
            'post'    => Post::find((int) $id),
            'product' => \App\Models\Product::where('id', (int) $id)->where('status', 'active')->first(),
            'profile' => User::where('is_active', true)->where(fn ($q) => is_numeric($id) ? $q->where('id', (int) $id) : $q->where('username', ltrim((string) $id, '@')))->first(),
            'room'    => DB::table('rooms')->where('id', (int) $id)->first(),
            'sound'   => \App\Models\Sound::find((int) $id),
            'comment' => \App\Models\Comment::find((int) $id),
            'story'   => DB::table('stories')->where('id', (int) $id)->where('expires_at', '>', now())->first(),
            default   => null,
        };
    }

    /** The value stored in messages.shared_id (videos use the numeric id, like before). */
    private function idOf(string $type, $item)
    {
        return $item->id;
    }

    private function countOf($item): int
    {
        try { return method_exists($item, 'fresh') ? (int) ($item->fresh()->shares_count ?? 0) : 0; } catch (\Throwable) { return 0; }
    }

    /**
     * Log the share. The public counter and the feed's "viral" signal go up once per person per item per day,
     * so nobody can pump a video by tapping share fifty times.
     */
    private function recordShare(int $userId, string $type, $item, string $target, ?int $targetUserId): void
    {
        $already = DB::table('shares')->where('user_id', $userId)->where('shareable_type', $type)->where('shareable_id', $item->id)
            ->where('created_at', '>', now()->subDay())->exists();

        DB::table('shares')->insert([
            'user_id' => $userId, 'shareable_type' => $type, 'shareable_id' => $item->id,
            'target' => $target, 'target_user_id' => $targetUserId, 'created_at' => now(),
        ]);
        if ($already) return;

        // only things that have a counter column (videos, posts, maybe products) get one
        if (method_exists($item, 'increment') && \Illuminate\Support\Facades\Schema::hasColumn($item->getTable(), 'shares_count')) {
            $item->increment('shares_count');
        }
        if ($type === 'video') {
            try { app(\App\Services\FeedService::class)->recordEvent('video_share', $item, $userId); } catch (\Throwable $e) {}
        }
    }
}
