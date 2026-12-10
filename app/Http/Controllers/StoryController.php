<?php

namespace App\Http\Controllers;

use App\Models\Post;
use App\Models\Video;
use App\Services\StorageService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;

/** 24-hour stories (WhatsApp-status style): my own photo/text/video, or a video / community post shared to my story. */
class StoryController extends Controller
{
    private const DEFAULT_RING = '#ff5c00';

    /** Tray: me + people I follow who have an active story. Unseen first. */
    public function tray(): JsonResponse
    {
        $me = Auth::id();
        $ids = DB::table('follows')->where('follower_id', $me)->pluck('following_id')->push($me)->unique()->all();
        $blocked = DB::table('user_blocks')->where('blocker_id', $me)->pluck('blocked_id')
            ->merge(DB::table('user_blocks')->where('blocked_id', $me)->pluck('blocker_id'))->all();

        $rows = DB::table('stories')->whereIn('user_id', $ids)->whereNotIn('user_id', $blocked)->where('expires_at', '>', now())
            ->orderBy('created_at')->get(['id', 'user_id', 'bg_color', 'created_at']);
        if ($rows->isEmpty()) return response()->json([]);

        $seen = DB::table('story_views')->where('viewer_id', $me)->whereIn('story_id', $rows->pluck('id'))->pluck('story_id')->flip();
        $users = \App\Models\User::whereIn('id', $rows->pluck('user_id')->unique())->where('is_active', true)->select('id', 'name', 'username', 'avatar')->get()->keyBy('id');

        $out = [];
        foreach ($rows->groupBy('user_id') as $uid => $list) {
            if (!$users->has($uid)) continue;
            $u = $users[$uid];
            $out[] = [
                'user' => ['id' => $u->id, 'name' => $u->name, 'username' => $u->username, 'avatar_url' => $u->avatar_url],
                'count' => $list->count(),
                'all_seen' => $list->every(fn ($r) => $seen->has($r->id)),
                'ring_color' => $list->last()->bg_color ?: self::DEFAULT_RING,
                'latest_at' => $list->last()->created_at,
                'is_me' => (int) $uid === $me,
            ];
        }
        usort($out, fn ($a, $b) => ($b['is_me'] <=> $a['is_me']) ?: ($a['all_seen'] <=> $b['all_seen']) ?: strcmp($b['latest_at'], $a['latest_at']));
        return response()->json($out);
    }

    /** Ring status for ONE profile (so the profile avatar can glow). */
    public function status(\App\Models\User $user): JsonResponse
    {
        $me = Auth::id();
        if ($me && \App\Support\ShareRules::blockedEitherWay($me, $user->id)) return response()->json(['has_story' => false]);
        $rows = DB::table('stories')->where('user_id', $user->id)->where('expires_at', '>', now())->orderBy('created_at')->get(['id', 'bg_color']);
        if ($rows->isEmpty()) return response()->json(['has_story' => false]);
        $seen = $me ? DB::table('story_views')->where('viewer_id', $me)->whereIn('story_id', $rows->pluck('id'))->pluck('story_id')->flip() : collect();
        return response()->json([
            'has_story' => true,
            'all_seen'  => $me ? $rows->every(fn ($r) => $seen->has($r->id)) : false,
            'count'     => $rows->count(),
            'ring_color' => $rows->last()->bg_color ?: self::DEFAULT_RING,
        ]);
    }

    /** GET /api/stories/rings?ids=1,2,3 — ring state for many avatars at once (so rings show everywhere in the app). */
    public function rings(Request $request): JsonResponse
    {
        $ids = collect(explode(',', (string) $request->query('ids', '')))->map(fn ($i) => (int) $i)->filter()->unique()->take(80)->values();
        if ($ids->isEmpty()) return response()->json((object) []);
        $me = Auth::id();
        $blocked = $me ? DB::table('user_blocks')->where('blocker_id', $me)->pluck('blocked_id')->merge(DB::table('user_blocks')->where('blocked_id', $me)->pluck('blocker_id'))->all() : [];
        $rows = DB::table('stories')->whereIn('user_id', $ids)->whereNotIn('user_id', $blocked)->where('expires_at', '>', now())->orderBy('created_at')->get(['id', 'user_id', 'bg_color']);
        $seen = $me && $rows->isNotEmpty() ? DB::table('story_views')->where('viewer_id', $me)->whereIn('story_id', $rows->pluck('id'))->pluck('story_id')->flip() : collect();
        $out = [];
        foreach ($rows->groupBy('user_id') as $uid => $list) {
            $out[$uid] = ['has_story' => true, 'all_seen' => $me ? $list->every(fn ($r) => $seen->has($r->id)) : false, 'ring_color' => $list->last()->bg_color ?: self::DEFAULT_RING];
        }
        return response()->json((object) $out);
    }

    /** POST /api/stories/{story}/reply { body } — a reply to someone's story arrives in their chat with a small story card. */
    public function reply(Request $request, int $story): JsonResponse
    {
        $data = $request->validate(['body' => 'required|string|max:500']);
        $row = DB::table('stories')->where('id', $story)->where('expires_at', '>', now())->first();
        if (!$row) return response()->json(['message' => 'That story is gone.'], 404);
        $me = Auth::user();
        if ((int) $row->user_id === $me->id) return response()->json(['message' => 'You cannot reply to your own story.'], 422);
        if (\App\Support\ShareRules::blockedEitherWay($me->id, (int) $row->user_id)) return response()->json(['message' => "Can't reply to this story."], 403);
        if ($r = \App\Support\ChatRestriction::active($me->id, 'dm')) return response()->json(['message' => \App\Support\ChatRestriction::message($r)], 403);
        $follows = DB::table('follows')->where('follower_id', $me->id)->where('following_id', $row->user_id)->exists();
        if (!$follows && !\App\Support\ShareRules::canSend($me->id, (int) $row->user_id)[0]) return response()->json(['message' => "Can't reply to this story."], 403);

        app(ShareController::class)->deliver($me, (int) $row->user_id, 'story', (int) $story, trim($data['body']));
        return response()->json(['ok' => true]);
    }

    /** All active stories of one person, oldest first, with the shared item resolved. */
    public function userStories(\App\Models\User $user): JsonResponse
    {
        $me = Auth::id();
        if ($me && $user->id !== $me && \App\Support\ShareRules::blockedEitherWay($me, $user->id)) return response()->json([]);

        $rows = DB::table('stories')->where('user_id', $user->id)->where('expires_at', '>', now())->orderBy('created_at')->get();
        $seen = $me ? DB::table('story_views')->where('viewer_id', $me)->whereIn('story_id', $rows->pluck('id'))->pluck('story_id')->flip() : collect();
        $storage = app(StorageService::class);

        return response()->json($rows->map(function ($r) use ($seen, $storage, $user, $me) {
            $item = [
                'id' => $r->id, 'kind' => $r->kind, 'caption' => $r->caption, 'bg_color' => $r->bg_color,
                'created_at' => \Illuminate\Support\Carbon::parse($r->created_at)->toIso8601String(), 'expires_at' => \Illuminate\Support\Carbon::parse($r->expires_at)->toIso8601String(),
                'views_count' => $user->id === $me ? (int) $r->views_count : null,
                'viewed' => $seen->has($r->id),
                'media_url' => $r->media_path ? $storage->url($r->media_path) : null,
                'media_type' => $r->media_type,
                'shared' => null,
                'overlays' => json_decode($r->overlays ?? 'null', true) ?: [],
                'sound' => $this->soundFor($r->sound_id ?? null, $me),
                'products' => $this->productsFor($r->product_ids ?? null, $user),
            ];
            if ($r->kind === 'video_ref') {
                $v = Video::with('user:id,name,username,avatar')->find($r->ref_id);
                $item['shared'] = $v ? ['type' => 'video', 'ulid' => $v->ulid, 'title' => $v->title, 'thumbnail' => $v->thumbnail_url_full, 'stream' => $v->video_stream_url, 'owner' => $this->owner($v->user), 'url' => "/@{$v->user?->username}/video/{$v->ulid}"] : ['type' => 'gone'];
            } elseif ($r->kind === 'post_ref') {
                $p = Post::with(['user:id,name,username,avatar', 'media'])->find($r->ref_id);
                $item['shared'] = $p ? ['type' => 'post', 'id' => $p->id, 'content' => mb_substr((string) $p->content, 0, 600), 'media' => $p->media->take(1)->map(fn ($m) => ['url' => $m->media_url ?? $m->url ?? null, 'type' => $m->media_type ?? $m->type ?? 'image'])->filter(fn ($m) => $m['url'])->values()->all() ?: ($p->media_url ? [['url' => $p->media_url, 'type' => $p->media_type ?? 'image']] : []), 'owner' => $this->owner($p->user), 'url' => "/community/posts/{$p->id}"] : ['type' => 'gone'];
            }
            return $item;
        })->values());
    }

    /** Music on a story, shaped for the "about this sound" sheet. null when gone / private. */
    private function soundFor($id, ?int $me): ?array
    {
        if (!$id) return null;
        $s = \App\Models\Sound::find($id);
        if (!$s || !$s->is_active || (!$s->is_public && (int) $s->user_id !== (int) $me)) return null;
        return $s->toApi($me);
    }

    /** Tagged products (live ones only). */
    private function productsFor($json, \App\Models\User $owner): array
    {
        $ids = is_string($json) ? json_decode($json, true) : $json;
        if (!is_array($ids) || !$ids) return [];
        return \App\Models\Product::whereIn('id', $ids)->where('seller_id', $owner->id)->where('status', 'active')->get()
            ->map(fn ($p) => [
                'id' => $p->id, 'name' => $p->name, 'price' => $p->price, 'compare_price' => $p->compare_price,
                'image' => $p->primary_image, 'url' => "/@{$owner->username}/products/{$p->slug}",
            ])->values()->all();
    }

    /** GET /api/stories/my-products — products I can tag on a story */
    public function myProducts(): JsonResponse
    {
        $rows = \App\Models\Product::where('seller_id', Auth::id())->where('status', 'active')
            ->orderByDesc('id')->limit(60)->get(['id', 'name', 'price', 'images', 'slug']);
        return response()->json($rows->map(fn ($p) => ['id' => $p->id, 'name' => $p->name, 'price' => $p->price, 'image' => $p->primary_image])->values());
    }

    /** Text laid over a story: [{text,x,y,color,size}] — x/y are percentages. Cleaned so nothing odd gets stored. */
    public static function cleanOverlays($raw): ?string
    {
        $arr = is_string($raw) ? json_decode($raw, true) : $raw;
        if (!is_array($arr)) return null;
        $num = fn ($v, $lo, $hi, $d) => is_numeric($v) ? max($lo, min($hi, (float) $v)) : $d;
        $out = [];
        foreach (array_slice($arr, 0, 8) as $o) {
            if (!is_array($o)) continue;
            $t = trim((string) ($o['text'] ?? ''));
            $lines = [];
            foreach (array_slice((array) ($o['lines'] ?? []), 0, 12) as $l) {
                $lines[] = ['t' => mb_substr((string) ($l['t'] ?? ''), 0, 140), 'x' => $num($l['x'] ?? 0, 0, 3000, 0), 'w' => $num($l['w'] ?? 0, 0, 3000, 0)];
            }
            if ($t === '' || !$lines) continue;          // same text format as video uploads (v2); anything else is ignored
            $out[] = [
                'v' => 2,
                'id' => (int) ($o['id'] ?? 0),
                'text' => mb_substr($t, 0, 140),
                'font' => in_array($o['font'] ?? '', ['modern', 'classic', 'script'], true) ? $o['font'] : 'modern',
                'color' => preg_match('/^#[0-9a-fA-F]{6}$/', (string) ($o['color'] ?? '')) ? $o['color'] : '#FFFFFF',
                'style' => in_array($o['style'] ?? '', ['plain', 'outline', 'highlight'], true) ? $o['style'] : 'plain',
                'align' => in_array($o['align'] ?? '', ['left', 'center', 'right'], true) ? $o['align'] : 'center',
                'size' => $num($o['size'] ?? 32, 8, 120, 32),
                'scale' => $num($o['scale'] ?? 1, 0.2, 8, 1),
                'rotation' => $num($o['rotation'] ?? 0, -720, 720, 0),
                'cx' => $num($o['cx'] ?? 50, 0, 100, 50), 'cy' => $num($o['cy'] ?? 50, 0, 100, 50),
                'lines' => $lines,
                'block_w' => $num($o['block_w'] ?? 1, 1, 3000, 1), 'block_h' => $num($o['block_h'] ?? 1, 1, 3000, 1), 'pad_x' => $num($o['pad_x'] ?? 0, 0, 200, 0),
                'frame_w' => $num($o['frame_w'] ?? 390, 100, 3000, 390), 'frame_h' => $num($o['frame_h'] ?? 693, 100, 3000, 693),
            ];
        }
        return $out ? json_encode($out) : null;
    }

    /** Only my own live products, max 3. */
    public static function cleanProducts($raw, int $userId): ?string
    {
        $asked = is_string($raw) ? json_decode($raw, true) : $raw;
        if (!is_array($asked) || !$asked) return null;
        $ok = \App\Models\Product::where('seller_id', $userId)->where('status', 'active')
            ->whereIn('id', array_slice(array_map('intval', $asked), 0, 6))->pluck('id')->take(3)->values()->all();
        return $ok ? json_encode($ok) : null;
    }

    private function owner($u): ?array
    {
        return $u ? ['id' => $u->id, 'name' => $u->name, 'username' => $u->username, 'avatar_url' => $u->avatar_url] : null;
    }

    /** POST /api/stories — photo/video upload or a text story with a background colour */
    public function store(Request $request): JsonResponse
    {
        $request->validate([
            'media'    => 'nullable|file|mimes:jpg,jpeg,png,webp,mp4,mov|max:30720',
            'text'     => 'nullable|string|max:1000',
            'caption'  => 'nullable|string|max:1000',
            'bg_color' => ['nullable', 'regex:/^#[0-9a-fA-F]{6}$/'],
            'sound_id' => 'nullable|integer',
            'product_ids' => 'nullable|string|max:200',   // JSON array, e.g. [3,9]
            'overlays' => 'nullable|string|max:3000',
        ]);
        if (!$request->hasFile('media') && !trim((string) $request->input('text'))) {
            return response()->json(['message' => 'Add a photo, a video or some text.'], 422);
        }
        if (DB::table('stories')->where('user_id', Auth::id())->where('expires_at', '>', now())->count() >= 30) {
            return response()->json(['message' => 'You have 30 stories live already. Wait for some to expire.'], 429);
        }

        $path = $type = null; $kind = 'text'; $caption = trim((string) $request->input('caption', '')) ?: null;
        if ($request->hasFile('media')) {
            $f = $request->file('media');
            $type = str_starts_with((string) $f->getMimeType(), 'video') ? 'video' : 'image';
            $path = app(StorageService::class)->uploadCommunityMedia($f, $type);
            $kind = $type === 'video' ? 'video' : 'photo';
        } else {
            $caption = trim((string) $request->input('text'));
        }

        // Music: only a sound that is live and public (or my own).
        $soundId = null;
        if ($request->filled('sound_id')) {
            $snd = \App\Models\Sound::find((int) $request->input('sound_id'));
            if ($snd && $snd->is_active && ($snd->is_public || (int) $snd->user_id === Auth::id())) $soundId = $snd->id;
        }
        $productIds = $request->filled('product_ids') ? self::cleanProducts($request->input('product_ids'), Auth::id()) : null;
        $overlays = $request->filled('overlays') ? self::cleanOverlays($request->input('overlays')) : null;
        $hasCols = \Illuminate\Support\Facades\Schema::hasColumn('stories', 'overlays');

        $id = DB::table('stories')->insertGetId([
            'user_id' => Auth::id(), 'kind' => $kind, 'media_path' => $path, 'media_type' => $type, 'caption' => $caption,
            'bg_color' => $request->input('bg_color'), 'expires_at' => now()->addDay(), 'created_at' => now(), 'updated_at' => now(),
        ] + ($hasCols ? ['sound_id' => $soundId, 'product_ids' => $productIds, 'overlays' => $overlays] : []));
        self::announce(Auth::id());
        return response()->json(['id' => $id], 201);
    }

    /** Tell followers (and my own other devices) that my stories changed so their tray updates without a refresh. */
    private static function announce(int $userId): void
    {
        try {
            $ids = DB::table('follows')->where('following_id', $userId)->limit(2000)->pluck('follower_id')->push($userId)->unique()->values()->all();
            event(new \App\Events\StoriesChanged($userId, $ids));
        } catch (\Throwable $e) { report($e); }
    }

    public function destroy(int $story): JsonResponse
    {
        $row = DB::table('stories')->where('id', $story)->first();
        if (!$row || ((int) $row->user_id !== Auth::id() && Auth::user()->role !== 'admin')) return response()->json(['message' => 'Not allowed.'], 403);
        DB::table('stories')->where('id', $story)->delete();
        self::announce((int) $row->user_id);
        return response()->json(['ok' => true]);
    }

    public function view(int $story): JsonResponse
    {
        $row = DB::table('stories')->where('id', $story)->where('expires_at', '>', now())->first();
        if (!$row) return response()->json(['ok' => true]);
        $new = DB::table('story_views')->insertOrIgnore(['story_id' => $story, 'viewer_id' => Auth::id(), 'created_at' => now()]);
        // my own views only grey out my ring; they don't add to the count
        if ($new && (int) $row->user_id !== Auth::id()) DB::table('stories')->where('id', $story)->increment('views_count');
        return response()->json(['ok' => true]);
    }

    public function viewers(int $story): JsonResponse
    {
        $row = DB::table('stories')->where('id', $story)->first();
        if (!$row || (int) $row->user_id !== Auth::id()) return response()->json(['message' => 'Not allowed.'], 403);
        $users = DB::table('story_views')->join('users', 'users.id', '=', 'story_views.viewer_id')->where('story_id', $story)->where('story_views.viewer_id', '!=', $row->user_id)
            ->orderByDesc('story_views.created_at')->limit(200)->get(['users.id', 'users.name', 'users.username', 'users.avatar', 'story_views.created_at as at']);
        return response()->json($users->map(fn ($u) => ['id' => $u->id, 'name' => $u->name, 'username' => $u->username, 'avatar_url' => \App\Models\User::find($u->id)?->avatar_url, 'at' => \Illuminate\Support\Carbon::parse($u->at)->toIso8601String()]));
    }
}
