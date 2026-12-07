<?php

namespace App\Http\Controllers;

use App\Jobs\ExtractOriginalSoundJob;
use App\Jobs\MixSoundJob;
use App\Jobs\ProcessVideoJob;
use App\Models\Product;
use App\Models\Sound;
use App\Models\Video;
use App\Services\FeedService;
use App\Services\StorageService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Bus;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\Http;
use Inertia\Inertia;
use Inertia\Response;

class VideoController extends Controller
{
    use \App\Http\Controllers\Concerns\HidesBlockedUsers;

    public function __construct(
        private readonly FeedService $feedService,
        private readonly StorageService $storageService,
    ) {
    }

    // ── Helpers ───────────────────────────────────────────────────────────────

    /**
     * Serialize a collection of videos for API responses.
     * Normalises comments_count to include replies (all_comments_count).
     */

    private function serializeVideos($videos): array
    {
        if ($videos->isEmpty()) return [];

        $userId    = Auth::id();
        $videoIds  = $videos->pluck('id')->filter()->unique()->toArray();
        $sellerIds = $videos->pluck('user_id')->filter()->unique()->toArray();

        // ── NEW: Batch-fetch per-user flags in 3 queries total ────────────────
        // Previously these defaulted to false on every request.
        // Now we look them up once for the whole batch before the map.
        $likedIds     = [];
        $savedIds     = [];
        $followingIds = [];

        if ($userId && !empty($videoIds)) {
            $likedIds = \DB::table('video_likes')
                ->where('user_id', $userId)
                ->whereIn('video_id', $videoIds)
                ->pluck('video_id')
                ->flip()   // flip to [video_id => 0] for O(1) isset() lookup
                ->toArray();

            $savedIds = \DB::table('video_saves')
                ->where('user_id', $userId)
                ->whereIn('video_id', $videoIds)
                ->pluck('video_id')
                ->flip()
                ->toArray();

            if (!empty($sellerIds)) {
                $followingIds = \DB::table('follows')
                    ->where('follower_id', $userId)
                    ->whereIn('following_id', $sellerIds)
                    ->pluck('following_id')
                    ->flip()
                    ->toArray();
            }
        }
        // ── END NEW ───────────────────────────────────────────────────────────

        return $videos
            ->map(function ($v) use ($likedIds, $savedIds, $followingIds) {
                // ── UNCHANGED: your existing guard ────────────────────────────
                if (!is_object($v)) return null;

                // ── UNCHANGED: your existing Eloquent/array conversion ────────
                $arr = ($v instanceof \Illuminate\Database\Eloquent\Model)
                    ? $v->toArray()
                    : (array) $v;

                // ── UNCHANGED: your existing URL accessors ────────────────────
                $arr['video_stream_url']   = ($v instanceof \Illuminate\Database\Eloquent\Model)
                    ? $v->video_stream_url
                    : ($arr['video_stream_url'] ?? null);

                $arr['thumbnail_url_full'] = ($v instanceof \Illuminate\Database\Eloquent\Model)
                    ? $v->thumbnail_url_full
                    : ($arr['thumbnail_url_full'] ?? null);

                // ── UNCHANGED: your existing comments_count normalisation ─────
                $arr['comments_count'] = $v->all_comments_count ?? $v->comments_count ?? 0;

                // ── CHANGED: was ?? false, now uses batch lookup ───────────────
                // Old: $arr['is_liked'] = $arr['is_liked'] ?? false;
                // New: look up from the pre-fetched sets above
                $videoId  = $arr['id']      ?? null;
                $sellerId = $arr['user_id'] ?? null;

                $arr['is_liked']     = $videoId  ? isset($likedIds[$videoId])     : false;
                $arr['is_saved']     = $videoId  ? isset($savedIds[$videoId])      : false;
                $arr['is_following'] = $sellerId ? isset($followingIds[$sellerId]) : false;

                return $arr;
            })
            ->filter() // ── UNCHANGED: your existing null filter ───────────────
            ->values()
            ->toArray();
    }

    // ── Inertia Pages ─────────────────────────────────────────────────────────

    public function index(): Response
    {
        return Inertia::render('Feed/Index', [
            'initialVideos' => $this->serializeVideos(
                $this->feedService->getForYouPage(userId: Auth::id(), limit: 5)
            ),
        ]);
    }

    public function create(): Response
    {
        if (!Auth::check()) {
            abort(403, 'Sign in to upload videos.');
        }

        $products = Auth::user()
            ->products()
            ->where('status', 'active')
            ->get(['id', 'name', 'price', 'compare_price', 'stock_quantity', 'images']);

        return Inertia::render('Seller/Upload', ['products' => $products]);
    }

 public function show(string $username, Video $video): Response
{
    // ── Deleted or inactive: render the frozen-loop gone page ─────────────
    // Blocked either way, or the creator is banned/deleted: show the "gone" page, never their media
    $blockedCreator = $this->isBlockedWith($video->user_id) || $this->accountUnavailable($video->user);
    if ($blockedCreator || $video->trashed() || !in_array($video->status, ['active', 'processing', 'pending'])) {

        // toArray() triggers $appends so video_stream_url and thumbnail_url_full
        // are computed by the accessors — this is why you were getting empty data
        $arr = $video->toArray();

        $deletedVideo = $blockedCreator
            ? ['video_stream_url' => null, 'thumbnail_url_full' => null, 'title' => null]
            : [
                'video_stream_url'   => $arr['video_stream_url']   ?? null,
                'thumbnail_url_full' => $arr['thumbnail_url_full'] ?? null,
                'title'              => $arr['title']              ?? null,
            ];

        $hashtags = is_array($video->hashtags)
            ? $video->hashtags
            : json_decode($video->hashtags ?? '[]', true);

        $blockedIds   = $this->blockedUserIds();
        $alternatives = Video::active()
            ->where('id', '!=', $video->id)
            ->when($blockedIds, fn($q) => $q->whereNotIn('user_id', $blockedIds))
            ->when(!empty($hashtags), fn($q) => $q->where(function ($inner) use ($hashtags) {
                foreach ($hashtags as $tag) {
                    $inner->orWhereRaw("hashtags::text ilike ?", ["%{$tag}%"]);
                }
            }))
            ->with('user:id,name,username,avatar,is_verified')
            ->withCount(['allComments'])
            ->inRandomOrder()
            ->limit(12)
            ->get();

        return Inertia::render('Errors/VideoGone', [
            'deletedVideo' => $deletedVideo,
            'alternatives' => $this->serializeVideos($alternatives),
            'categoryHint' => !empty($hashtags) ? '#' . ltrim($hashtags[0], '#') : null,
        ]);
    }

    // ── Everything below is unchanged ────────────────────────────────────
    $video->loadMissing('user:id,name,username,avatar,is_verified,followers_count');

    if (!$video->user || $video->user->username !== $username) {
        abort(404);
    }

    if (in_array($video->status, ['processing', 'pending'])) {
        return Inertia::render('Video/Processing', ['video' => $video]);
    }

    $video->load([
        'products' => fn($q) => $q->where('status', 'active')
            ->with('seller:id,name,username'),
    ]);

    $video->loadCount(['allComments']);

    $isLiked     = Auth::check() && $video->likes()->where('user_id', Auth::id())->exists();
    $isSaved     = Auth::check() && $video->savedByUsers()->where('user_id', Auth::id())->exists();
    $isFollowing = Auth::check() && Auth::user()->isFollowing($video->user);

    $sellerVideos = Video::active()
        ->where('user_id', $video->user_id)
        ->where('id', '!=', $video->id)
        ->with([
            'user:id,name,username,avatar,is_verified,location',
            'products' => fn($q) => $q->where('status', 'active')->with('seller:id,name,username'),
        ])
        ->withCount(['allComments'])
        ->latest()
        ->limit(10)
        ->get();

    // Playlists. Opened from Saved / Liked / Viewed (?from=saved|liked|viewed), from someone's profile (?from=profile),
    // or from a chat (?from=chat&c=ID): the page keeps playing THAT list. Videos above the current one are the
    // earlier items of the list, videos below are the later ones, and the page opens on the one you tapped.
    $playlist = null;
    $from = request()->query('from');
    $orderIds = null;
    $sharedByMain = null;
    $sharedBy     = [];

    if (Auth::check() && in_array($from, ['saved', 'liked', 'viewed'], true)) {
        $uid = Auth::id();
        $orderIds = match ($from) {
            'saved'  => \DB::table('video_saves')->where('user_id', $uid)->orderByDesc('created_at')->limit(150)->pluck('video_id'),
            'liked'  => \DB::table('video_likes')->where('user_id', $uid)->orderByDesc('created_at')->limit(150)->pluck('video_id'),
            'viewed' => \App\Models\VideoView::where('user_id', $uid)->latest()->limit(400)->pluck('video_id')->unique()->take(150)->values(),
        };
        $playlist = $from;
    } elseif ($from === 'profile') {
        // the creator's own videos, newest first, exactly like their profile grid
        $orderIds = Video::active()->where('user_id', $video->user_id)->latest()->limit(200)->pluck('id');
        $playlist = 'profile';
    } elseif (Auth::check() && $from === 'chat' && request()->query('c')) {
        $convId = (int) request()->query('c');
        $mine = \DB::table('conversation_user')->where('conversation_id', $convId)->where('user_id', Auth::id())->first();
        if ($mine) {
            $rows = \DB::table('messages')
                ->join('users', 'users.id', '=', 'messages.sender_id')
                ->where('messages.conversation_id', $convId)->where('messages.shared_type', 'video')
                ->where('messages.is_deleted', false)
                ->when($mine->cleared_at, fn ($q) => $q->where('messages.created_at', '>', $mine->cleared_at))
                ->orderBy('messages.id')
                ->get(['messages.shared_id as video_id', 'messages.id as message_id', 'messages.created_at as at', 'users.id as uid', 'users.name', 'users.username', 'users.avatar']);

            $info = fn ($r) => ['id' => $r->uid, 'name' => $r->name, 'username' => $r->username, 'avatar_url' => \App\Models\User::find($r->uid)?->avatar_url, 'at' => $r->at, 'is_me' => (int) $r->uid === Auth::id()];
            $latestPerVideo = $rows->groupBy('video_id')->map(fn ($g) => $g->last());
            $orderIds = $rows->pluck('video_id')->unique()->values();
            if (isset($latestPerVideo[$video->id])) $sharedByMain = $info($latestPerVideo[$video->id]);
            foreach ($latestPerVideo as $vid => $r) { $sharedBy[(int) $vid] = $info($r); }
            $playlist = 'chat';
        }
    }

    $initialBefore = [];
    if ($orderIds !== null) {
        $orderIds = $orderIds->values();
        $pos = $orderIds->search($video->id);
        if ($pos === false) { $beforeIds = collect(); $afterIds = $orderIds->take(40); }
        else { $beforeIds = $orderIds->slice(max(0, $pos - 30), min(30, $pos))->values(); $afterIds = $orderIds->slice($pos + 1, 60)->values(); }

        $load = function ($ids) use ($sharedBy) {
            if ($ids->isEmpty()) return [];
            $pos = $ids->flip();
            $vids = Video::active()->whereIn('id', $ids)
                ->with(['user:id,name,username,avatar,is_verified,location', 'products' => fn ($q) => $q->where('status', 'active')->with('seller:id,name,username')])
                ->withCount(['allComments'])->get()
                ->sortBy(fn ($v) => $pos[$v->id] ?? PHP_INT_MAX)->values();
            return array_map(function ($arr) use ($vids, $sharedBy) {
                return $arr;
            }, $this->serializeVideos($vids));
        };
        $tag = function (array $list) use ($sharedBy) {
            return array_map(function ($v) use ($sharedBy) {
                $vid = $v['id'] ?? null;
                return $vid && isset($sharedBy[(int) $vid]) ? array_merge($v, ['shared_by' => $sharedBy[(int) $vid]]) : $v;
            }, $list);
        };
        $initialBefore = $tag($load($beforeIds));
        $sellerVideos  = collect($tag($load($afterIds)));
        // $sellerVideos below is already serialised; mark so we don't serialise twice
        $alreadySerialized = true;
    }

    $serialized = !empty($alreadySerialized) ? $sellerVideos->values()->all() : $this->serializeVideos($sellerVideos);

    return Inertia::render('Video/Show', [
        'playlist'            => $playlist,
        'video' => array_merge($video->toArray(), [
            'comments_count' => $video->all_comments_count ?? 0,
        ], $sharedByMain ? ['shared_by' => $sharedByMain] : []),
        'isLiked'             => $isLiked,
        'isSaved'             => $isSaved,
        'isFollowing'         => $isFollowing,
        'initialSellerVideos' => $serialized,
        'initialBefore'       => $initialBefore,
    ]);
}

    // ── API ───────────────────────────────────────────────────────────────────

    /**
     * POST /api/videos/upload-url
     * Gives the browser a short-lived link so it can send the video straight to R2/S3. The (large) video then never
     * passes through PHP: no worker is tied up for a minute while a phone uploads 60MB, which is what makes the
     * site answer 503 when several people (or one big upload plus normal traffic) hit a small server at once.
     * Returns { direct: false } when the disk can't do this (local dev): the browser then uploads the normal way.
     */
    public function uploadUrl(Request $request): JsonResponse
    {
        if (!Auth::check()) {
            return response()->json(['message' => 'Sign in to upload videos.'], 403);
        }

        $data = $request->validate([
            'content_type' => 'required|string|in:video/mp4,video/webm,video/quicktime,video/x-msvideo,video/x-matroska',
            'size'         => 'required|integer|min:1|max:524288000',
        ]);

        $diskName = config('filesystems.default', 'public');
        if (config("filesystems.disks.{$diskName}.driver") !== 's3') {
            return response()->json(['direct' => false]);
        }

        $ext = match ($data['content_type']) {
            'video/webm'       => 'webm',
            'video/quicktime'  => 'mov',
            'video/x-msvideo'  => 'avi',
            'video/x-matroska' => 'mkv',
            default            => 'mp4',
        };
        $key = 'videos/' . now()->format('Y/m/d') . '/' . \Illuminate\Support\Str::uuid() . '.' . $ext;

        try {
            $signed = Storage::disk($diskName)->temporaryUploadUrl($key, now()->addMinutes(45), ['ContentType' => $data['content_type']]);
        } catch (\Throwable $e) {
            \Illuminate\Support\Facades\Log::warning('Direct upload link failed, falling back', ['error' => $e->getMessage()]);
            return response()->json(['direct' => false]);
        }

        return response()->json([
            'direct'  => true,
            'url'     => $signed['url'],
            'headers' => $signed['headers'] ?? [],
            'key'     => $key,
            'token'   => self::uploadKeyToken($key, (int) Auth::id()),
        ]);
    }

    private static function uploadKeyToken(string $key, int $userId): string
    {
        return hash_hmac('sha256', $key . '|' . $userId, (string) config('app.key'));
    }

    public function store(Request $request): JsonResponse
    {
        if (!Auth::check()) {
            return response()->json(['message' => 'Sign in to upload videos.'], 403);
        }

        $request->validate([
            'video'     => 'required_without:video_key|file|mimes:mp4,mov,webm,avi,mkv|max:512000',
            'video_key'   => 'required_without:video|string|max:255',
            'video_token' => 'required_with:video_key|string|max:128',   // set when the browser already uploaded the file straight to storage
            'title' => 'nullable|string|max:200',
            'description' => 'nullable|string|max:1000',
            'hashtags' => 'nullable|string',
            'kind' => 'nullable|in:entertainment,haul,review',
            'text_overlays'      => 'nullable|string|max:60000',  // JSON string
            'duration_seconds'   => 'nullable|integer|min:1',
            'overlay_images'     => 'nullable|array|max:20',      // one PNG per v2 text overlay, in order
            'overlay_images.*'   => 'file|mimes:png|max:4096',
            'cover_image'        => 'nullable|file|mimes:jpg,jpeg,png,webp|max:4096',   // poster frame WITH the creator's text drawn on it
            'sound_id'           => 'nullable|integer|exists:sounds,id',
            'sound_start'        => 'nullable|integer|min:0|max:86400',
            'sound_end'          => 'nullable|numeric|min:0|max:86400',
            'music_volume'       => 'nullable|numeric|min:0|max:1',
            'original_volume'    => 'nullable|numeric|min:0|max:1',
            'allow_sound_reuse'  => 'nullable|boolean',
            'rights'             => 'accepted',
            'enhance'            => 'nullable|boolean',
        ], [
            'video.max' => 'Video must be under 500MB.',
            'rights.accepted' => 'Please confirm you have the rights to everything in your video.',
            'video.mimes' => 'Only MP4, MOV, WebM, AVI and MKV files are allowed.',
            'video.file' => 'Please select a valid video file.',
        ]);

       
$hashtags = \App\Services\HashtagService::normalize($request->input('hashtags'));
        if ($request->filled('video_key')) {
            // The browser uploaded the file straight to storage (see uploadUrl()); verify it, don't trust the key blindly
            $key  = (string) $request->input('video_key');
            $disk = Storage::disk(config('filesystems.default', 'public'));
            // The key must be one we signed for THIS user (stateless HMAC, so it works across servers/caches)
            $okKey = str_starts_with($key, 'videos/') && !str_contains($key, '..')
                && hash_equals(self::uploadKeyToken($key, (int) Auth::id()), (string) $request->input('video_token'));
            // Safe to retry: if this exact upload was already saved (the browser retried after a gateway error that hid
            // our answer), hand back the same video instead of creating a duplicate.
            if ($okKey && ($dup = Video::where('user_id', Auth::id())->where('video_url', $key)->where('created_at', '>=', now()->subMinutes(10))->first())) {
                return response()->json(['message' => 'Video uploaded successfully.', 'video_id' => $dup->id, 'video_ulid' => $dup->ulid, 'status' => $dup->status], 201);
            }
            if (!$okKey || !$disk->exists($key)) {
                return response()->json(['message' => 'The video file did not arrive. Please try again.', 'errors' => ['video' => ['The video file did not arrive. Please try again.']]], 422);
            }
            $size = (int) $disk->size($key);
            if ($size > 500 * 1024 * 1024) {
                $disk->delete($key);
                return response()->json(['message' => 'Video must be under 500MB.', 'errors' => ['video' => ['Video must be under 500MB.']]], 422);
            }
            $path     = $key;
            $fileSize = $size;
        } else {
            $file     = $request->file('video');
            $path     = $this->storageService->uploadVideo($file);
            $fileSize = $file->getSize();
        }

        // Chosen sound (library track or another creator's original sound). Must still be active.
        $sound = $request->filled('sound_id') ? Sound::active()->find($request->integer('sound_id')) : null;

        $video = Video::create([
            'user_id' => Auth::id(),
            'title' => $request->input('title'),
            'description' => $request->input('description'),
            'hashtags' => $hashtags,
            'content_type' => $request->input('kind', 'entertainment'),
            'video_url' => $path,
            'file_size_bytes' => $fileSize,
            // Live immediately, like TikTok. The music mix (if any) and the streaming versions finish in the
            // background and are swapped in when ready.
            'status' => 'active',
            'published_at' => now(),
            'sound_id' => $sound?->id,
            'allow_sound_reuse' => $request->boolean('allow_sound_reuse', true),
            'enhance' => $request->boolean('enhance', false),
        ]);

        // @mentions in the caption: tagged people are notified
        try { app(\App\Services\MentionService::class)->notify($video->description, Auth::user(), 'video', "/@" . Auth::user()->username . "/video/{$video->ulid}"); } catch (\Throwable) {}


        

        if ($request->has('text_overlays')) {
            $decoded = json_decode($request->input('text_overlays', '[]'), true);
            if (is_array($decoded) && count($decoded) > 0) {
                // PNGs rendered by the editor, one per v2 overlay, kept so the downloaded file matches exactly
                $pngCount = 0;
                foreach ((array) $request->file('overlay_images', []) as $i => $png) {
                    Storage::disk(config('filesystems.default', 'public'))
                        ->putFileAs('overlays/' . $video->ulid, $png, ((int) $i) . '.png', 'public');
                    $pngCount = max($pngCount, ((int) $i) + 1);
                }
                $video->update(['text_overlays' => $this->cleanOverlays($decoded, $pngCount)]);
            }
        }

        // Thumbnail that shows the creator's text (the automatic one is just a frame of the video).
        // Kept under thumbnails/covers/ so ProcessVideoJob knows not to replace it.
        if ($request->hasFile('cover_image')) {
            try {
                $coverKey = 'thumbnails/covers/' . now()->format('Y/m/d') . '/' . \Illuminate\Support\Str::uuid() . '.jpg';
                Storage::disk(config('filesystems.default', 'public'))->putFileAs(dirname($coverKey), $request->file('cover_image'), basename($coverKey), 'public');
                $video->update(['thumbnail_url' => $coverKey]);
            } catch (\Throwable $e) {
                \Illuminate\Support\Facades\Log::warning('Cover image save failed: ' . $e->getMessage());
            }
        }

        if ($request->filled('duration_seconds')) {
        $video->update(['duration_seconds' => (int) $request->duration_seconds]);
        }

        dispatch(function () use ($video) {
    app(\App\Services\VideoCategoryTagger::class)->tag($video->fresh());
});

        // Notify followers from the queue, not inline. Doing it inline made the upload request wait for every
        // follower, which on a big account runs past the gateway timeout and shows up as a 503.
        $videoId  = $video->id;
        $sellerId = Auth::id();
        dispatch(function () use ($videoId, $sellerId) {
            $v      = Video::find($videoId);
            $seller = \App\Models\User::find($sellerId);
            if (!$v || !$seller) return;
            $seller->followers()->chunk(100, function ($followers) use ($v) {
                foreach ($followers as $follower) {
                    $follower->notify(new \App\Notifications\NewVideoNotification($v));
                }
            });
        });

        // Music mix (if any), original-sound extraction (if the creator allows reuse), then the existing processing
        $jobs = [];
        $volume = fn (string $k, float $d) => $request->filled($k) ? (float) $request->input($k) : $d;
        if ($sound) {
            $sound->increment('uses_count');
            // The part of the sound to use is limited to 2:30 (start..end); the sound itself can be any length
            $sStart = (int) $request->input('sound_start', 0);
            $sEnd   = $request->filled('sound_end') ? min((float) $request->input('sound_end'), $sStart + 150) : null;
            if ($sEnd !== null && $sEnd <= $sStart) $sEnd = null;
            $jobs[] = new MixSoundJob($video, $sound->id, $sStart, $volume('music_volume', 0.7), $volume('original_volume', 1.0), $sEnd);
        } elseif ($video->allow_sound_reuse && $volume('original_volume', 1.0) > 0) {
            $jobs[] = new ExtractOriginalSoundJob($video);
        }
        if (class_exists(ProcessVideoJob::class)) {
            $jobs[] = new ProcessVideoJob($video);
        }
        if ($jobs) {
            // If any job in the chain fails or is killed (timeout / too many attempts), never leave the video
            // stuck on "processing": the original upload is already stored, so just publish it.
            $videoId = $video->id;
            Bus::chain($jobs)
                ->catch(function (\Throwable $e) use ($videoId) {
                    \Illuminate\Support\Facades\Log::error('Video chain failed, publishing original', ['video' => $videoId, 'error' => $e->getMessage()]);
                    Video::whereKey($videoId)->whereIn('status', ['pending', 'processing'])->update(['status' => 'active']);
                })
                ->dispatch();
        }

        if ($request->filled('product_ids')) {
            // Only the seller's own products can be tagged; anything else is ignored
            $decodedIds = json_decode($request->input('product_ids'), true);
            $ids = $this->ownedProductIds(is_array($decodedIds) ? $decodedIds : []);
            if (!empty($ids)) {
                $video->products()->syncWithoutDetaching(
                    collect($ids)->mapWithKeys(fn($id) => [$id => ['sort_order' => 0]])->toArray()
                );
                $video->update(['is_for_sale' => true, 'content_type' => 'shopping']);
            }
        }

        app(\App\Services\HashtagService::class)->sync([], $hashtags, 'videos');

        return response()->json([
            'message' => 'Video uploaded successfully.',
            'video_id' => $video->id,
            'video_ulid' => $video->ulid,
            'status' => $video->status,
        ], 201);
    }

    /**
     * Of the given product ids, the ones that belong to the signed-in seller.
     * Goes through Product::seller() so it doesn't depend on the column name.
     */
    private function ownedProductIds(array $ids): array
    {
        $ids = array_values(array_unique(array_filter(array_map('intval', $ids))));
        if (!$ids) return [];

        return Product::whereIn('id', $ids)
            ->whereHas('seller', fn ($q) => $q->whereKey(Auth::id()))
            ->pluck('id')
            ->all();
    }

    /**
     * Keeps only the fields the app understands from the creator's text overlays.
     * v2 overlays (new editor) are whitelisted and clamped; legacy v1 overlays pass through unchanged.
     * $pngCount = how many overlay PNGs arrived, so an overlay never points at a file that isn't there.
     */
    private function cleanOverlays(array $overlays, int $pngCount): array
    {
        $num = fn ($v, $lo, $hi, $d) => is_numeric($v) ? max($lo, min($hi, (float) $v)) : $d;
        $out = [];

        foreach (array_slice($overlays, 0, 20) as $o) {
            if (!is_array($o)) continue;
            if (($o['v'] ?? 0) !== 2) { $out[] = $o; continue; }

            $text = trim(preg_replace('/[^\P{C}\n]/u', '', (string) ($o['text'] ?? '')));
            if ($text === '') continue;

            $clean = [
                'v'       => 2,
                'id'      => $o['id'] ?? null,
                'text'    => mb_substr($text, 0, 140),
                'font'    => in_array($o['font'] ?? '', ['modern', 'classic', 'script'], true) ? $o['font'] : 'modern',
                'color'   => preg_match('/^#[0-9a-fA-F]{6}$/', (string) ($o['color'] ?? '')) ? $o['color'] : '#FFFFFF',
                'style'   => in_array($o['style'] ?? '', ['plain', 'outline', 'highlight'], true) ? $o['style'] : 'plain',
                'align'   => in_array($o['align'] ?? '', ['left', 'center', 'right'], true) ? $o['align'] : 'center',
                'size'    => $num($o['size'] ?? null, 10, 120, 32),
                'scale'   => $num($o['scale'] ?? null, 0.1, 10, 1),
                'rotation' => $num($o['rotation'] ?? null, -360, 360, 0),
                'cx'      => $num($o['cx'] ?? null, 0, 100, 50),
                'cy'      => $num($o['cy'] ?? null, 0, 100, 50),
                'frame_w' => $num($o['frame_w'] ?? null, 50, 4000, 390),
                'frame_h' => $num($o['frame_h'] ?? null, 50, 4000, 844),
                'block_w' => $num($o['block_w'] ?? null, 0, 4000, 0),
                'block_h' => $num($o['block_h'] ?? null, 0, 4000, 0),
                'pad_x'   => $num($o['pad_x'] ?? null, 0, 400, 0),
                'lines'   => collect(is_array($o['lines'] ?? null) ? array_slice($o['lines'], 0, 12) : [])
                    ->map(fn ($l) => ['t' => mb_substr((string) ($l['t'] ?? ''), 0, 140), 'w' => $num($l['w'] ?? null, 0, 4000, 0), 'x' => $num($l['x'] ?? null, -4000, 4000, 0)])
                    ->values()->all(),
            ];

            if (isset($o['png_index']) && is_numeric($o['png_index']) && (int) $o['png_index'] >= 0 && (int) $o['png_index'] < $pngCount) {
                $clean['png_index'] = (int) $o['png_index'];
                $clean['png_scale'] = $num($o['png_scale'] ?? null, 0.05, 20, 1);
                $clean['png_w']     = $num($o['png_w'] ?? null, 1, 8192, 0);
                $clean['png_h']     = $num($o['png_h'] ?? null, 1, 8192, 0);
            }
            $out[] = $clean;
        }

        return $out;
    }

    /**
     * POST /api/videos/photos   (multipart: photos[] up to 30, title, description, hashtags, kind, rights)
     * A photo post is stored as a Video row with media_type = 'photos' so feeds, likes, comments, saves,
     * tagged products and profiles all keep working with no extra plumbing.
     */
    public function storePhotos(Request $request): JsonResponse
    {
        if (!Auth::check()) {
            return response()->json(['message' => 'Sign in to post.'], 403);
        }

        $request->validate([
            'photos'      => 'nullable|array|max:30',
            'photos.*'    => 'file|mimes:jpg,jpeg,png,webp,gif|max:12288',
            'staged'      => 'nullable|array|max:30',
            'staged.*'    => 'string|max:300',
            'title'       => 'nullable|string|max:200',
            'description' => 'nullable|string|max:1000',
            'hashtags'    => 'nullable|string',
            'kind'        => 'nullable|in:entertainment,haul,review',
            'rights'      => 'accepted',
            'product_ids' => 'nullable|string',
            'sound_id'    => 'nullable|integer|exists:sounds,id',
            'sound_start' => 'nullable|integer|min:0|max:86400',
            'sound_end'   => 'nullable|numeric|min:0|max:86400',
            'music_volume' => 'nullable|numeric|min:0|max:1',
            'allow_sound_reuse' => 'nullable|boolean',
        ], [
            'photos.max'      => 'You can add up to 30 photos per post.',
            'staged.max'      => 'You can add up to 30 photos per post.',
            'photos.*.max'    => 'Each photo must be under 12MB.',
            'photos.*.mimes'  => 'Photos must be JPG, PNG, WebP or GIF.',
            'rights.accepted' => 'Please confirm you have the rights to everything in your post.',
        ]);

        $disk = Storage::disk(config('filesystems.default', 'public'));

        // Photos uploaded earlier in small batches (see stagePhotos). Only the caller's own staging folder is accepted.
        $stagePrefix = 'photos/staged/' . Auth::id() . '/';
        $staged = [];
        foreach ((array) $request->input('staged', []) as $sp) {
            if (is_string($sp) && str_starts_with($sp, $stagePrefix) && !str_contains($sp, '..') && $disk->exists($sp)) $staged[] = $sp;
        }
        $direct = (array) $request->file('photos', []);
        if (count($staged) + count($direct) < 1) {
            return response()->json(['message' => 'Add at least one photo.', 'errors' => ['photos' => ['Add at least one photo.']]], 422);
        }
        if (count($staged) + count($direct) > 30) {
            return response()->json(['message' => 'You can add up to 30 photos per post.', 'errors' => ['photos' => ['You can add up to 30 photos per post.']]], 422);
        }

        $paths = $staged;
        try {
            foreach ($direct as $file) {
                $ext   = strtolower($file->getClientOriginalExtension() ?: 'jpg');
                $name  = 'photos/' . now()->format('Y/m/d') . '/' . \Illuminate\Support\Str::uuid() . '.' . $ext;
                $disk->putFileAs(dirname($name), $file, basename($name), 'public');
                $paths[] = $name;
            }
        } catch (\Throwable $e) {
            foreach ($paths as $p) { try { $disk->delete($p); } catch (\Throwable) {} }
            \Illuminate\Support\Facades\Log::error('Photo post upload failed', ['error' => $e->getMessage()]);
            return response()->json(['message' => 'Could not save your photos. Please try again.'], 500);
        }

        $video = Video::create([
            'user_id'      => Auth::id(),
            'title'        => $request->input('title'),
            'description'  => $request->input('description'),
            'hashtags'     => \App\Services\HashtagService::normalize($request->input('hashtags')),
            'content_type' => $request->input('kind', 'entertainment'),
            'media_type'   => 'photos',
            'photos'       => $paths,
            'video_url'    => null,
            'thumbnail_url' => $paths[0],
            'status'       => 'active',
            'published_at' => now(),
            'allow_sound_reuse' => $request->boolean('allow_sound_reuse', true),
        ]);

        // @mentions in the caption: tagged people are notified
        try { app(\App\Services\MentionService::class)->notify($video->description, Auth::user(), 'video', "/@" . Auth::user()->username . "/video/{$video->ulid}"); } catch (\Throwable) {}

        // Optional sound that plays while the photos are on screen
        $sound = $request->filled('sound_id') ? Sound::active()->find($request->integer('sound_id')) : null;
        if ($sound) {
            $sound->increment('uses_count');
            $sStart = (int) $request->input('sound_start', 0);
            $sEnd   = $request->filled('sound_end') ? min((float) $request->input('sound_end'), $sStart + 150) : null;
            if ($sEnd !== null && $sEnd <= $sStart) $sEnd = null;
            $video->forceFill(['sound_id' => $sound->id, 'photo_sound' => ['start' => $sStart, 'end' => $sEnd, 'volume' => (float) $request->input('music_volume', 0.7)]])->save();
        }

        // Tag the seller's own products (anything else is ignored)
        if ($request->filled('product_ids')) {
            $decoded = json_decode($request->input('product_ids'), true);
            $ids = $this->ownedProductIds(is_array($decoded) ? $decoded : []);
            if (!empty($ids)) {
                $video->products()->syncWithoutDetaching(collect($ids)->mapWithKeys(fn($id) => [$id => ['sort_order' => 0]])->toArray());
                $video->update(['is_for_sale' => true, 'content_type' => 'shopping']);
            }
        }

        $videoId = $video->id; $sellerId = Auth::id();
        dispatch(function () use ($videoId, $sellerId) {
            $v = Video::find($videoId); $seller = \App\Models\User::find($sellerId);
            if (!$v || !$seller) return;
            $seller->followers()->chunk(100, function ($followers) use ($v) {
                foreach ($followers as $f) $f->notify(new \App\Notifications\NewVideoNotification($v));
            });
        });

        return response()->json(['message' => 'Posted.', 'video_id' => $video->id, 'video_ulid' => $video->ulid, 'status' => 'active', 'count' => count($paths)], 201);
    }

    /**
     * POST /api/videos/photos/stage   (multipart: photos[] up to 10 per call)
     * PHP silently drops every file past `max_file_uploads` (20 by default) in ONE request, which is why a post of 30
     * pictures kept only 20. The app now sends photos in small batches here, then posts the saved paths in `staged[]`.
     */
    public function stagePhotos(Request $request): JsonResponse
    {
        if (!Auth::check()) {
            return response()->json(['message' => 'Sign in to post.'], 403);
        }
        $request->validate([
            'photos'   => 'required|array|min:1|max:10',
            'photos.*' => 'file|mimes:jpg,jpeg,png,webp,gif|max:12288',
        ], [
            'photos.*.max'   => 'Each photo must be under 12MB.',
            'photos.*.mimes' => 'Photos must be JPG, PNG, WebP or GIF.',
        ]);

        $disk  = Storage::disk(config('filesystems.default', 'public'));
        $paths = [];
        try {
            foreach ($request->file('photos') as $file) {
                $ext  = strtolower($file->getClientOriginalExtension() ?: 'jpg');
                $name = 'photos/staged/' . Auth::id() . '/' . \Illuminate\Support\Str::uuid() . '.' . $ext;
                $disk->putFileAs(dirname($name), $file, basename($name), 'public');
                $paths[] = $name;
            }
        } catch (\Throwable $e) {
            foreach ($paths as $p) { try { $disk->delete($p); } catch (\Throwable) {} }
            \Illuminate\Support\Facades\Log::error('Photo staging failed', ['error' => $e->getMessage()]);
            return response()->json(['message' => 'Could not save your photos. Please try again.'], 500);
        }
        return response()->json(['paths' => $paths], 201);
    }

    public function feed(Request $request): JsonResponse
    {
        $type      = $request->input('type', 'for_you');
        $cursor    = (int) $request->input('cursor', 0);
        $limit     = min((int) $request->input('limit', 10), 20);
        $sessionId = $request->cookie('flockr_sid') ?? $request->header('X-Session-ID');
 
        // Seller feed
        if ($type === 'seller') {
            $sellerId    = (int) $request->input('seller_id');
            $excludeUlid = $request->input('exclude_ulid');
            if (!$sellerId || $this->isBlockedWith($sellerId)) return response()->json(['data' => [], 'has_more' => false]);
            $blockedIds = $this->blockedUserIds();
 
            $query = Video::active()
    ->with([
        'user' => fn($q) => $q->select('id', 'name', 'username', 'avatar', 'is_verified', 'location')
                          ->withActiveSubscriptionFlag(),
        'products' => fn($q) => $q->where('status', 'active')->with('seller:id,name,username'),
    ])
    ->withCount(['allComments']);
            if ($excludeUlid) $query->where('ulid', '!=', $excludeUlid);
 
            $sellerVideos = $query->where('user_id', $sellerId)->latest()->skip($cursor)->limit($limit)->get();
            $hasMore      = Video::active()->where('user_id', $sellerId)->when($excludeUlid, fn ($q) => $q->where('ulid', '!=', $excludeUlid))->count() > ($cursor + $sellerVideos->count());
 
            $needed = $limit - $sellerVideos->count();
            $random = collect();
            if ($needed > 0) {
                $excludeIds = $sellerVideos->pluck('id')->toArray();
                if ($excludeUlid) {
                    $mainId = Video::where('ulid', $excludeUlid)->value('id');
                    if ($mainId) $excludeIds[] = $mainId;
                }
                $random = Video::active()
                    ->where('user_id', '!=', $sellerId)
                    ->when($blockedIds, fn($q) => $q->whereNotIn('user_id', $blockedIds))
                    ->whereNotIn('id', array_filter($excludeIds))
                    ->with(['user:id,name,username,avatar,is_verified,location', 
                    'products' => fn($q) => $q->with('seller:id,name,username,avatar,is_verified'),
                    ])
                    ->withCount(['allComments'])
                    ->inRandomOrder()
                    ->limit($needed)
                    ->get();
            }
 
            return response()->json([
                'data'     => $this->serializeVideos($sellerVideos->concat($random)),
                'has_more' => $hasMore,
            ]);
        }
 
        // Explore feed
        if ($type === 'explore') {
            $q     = trim($request->input('q', ''));
            $query = Video::active()
    ->with([
        'user:id,name,username,avatar,is_verified,location',
        'products' => fn($q) => $q->where('status', 'active')->with('seller:id,name,username'),
    ])
    ->withCount(['allComments']);
            $query->whereHas('user')
                  ->when($this->blockedUserIds(), fn ($qq, $ids) => $qq->whereNotIn('user_id', $ids));
            if ($q) {
                $query->where(fn ($qb) =>
                    $qb->where('title', 'ilike', "%{$q}%")
                       ->orWhere('description', 'ilike', "%{$q}%")
                       ->orWhereRaw("hashtags::text ilike ?", ["%{$q}%"])
                );
            } else {
                $query->orderByDesc('views_count');
            }
            $videos = $query->skip($cursor)->limit($limit)->get();
            return response()->json(['data' => $this->serializeVideos($videos), 'has_more' => $videos->count() === $limit]);
        }
 
        // Standard feeds
$videos = match ($type) {
    'shop'      => $this->feedService->getShopFeed(Auth::id(), $cursor, $limit, $sessionId),
    'following' => $this->feedService->getFollowingFeed(Auth::id(), $cursor, $limit),
    'near_me'   => $this->feedService->getNearMeFeed(Auth::id(), Auth::user()?->location, $cursor, $limit),
    default     => $this->feedService->getForYouPage(Auth::id(), $limit, $cursor, $sessionId),
};

return response()->json([
    'data'        => $this->serializeVideos($videos),
    'next_cursor' => $videos->last() ? (is_array($videos->last()) ? $videos->last()['id'] : $videos->last()->id) : null,
    'has_more'    => $videos->count() === $limit,
]);
    }

    public function like(Video $video): JsonResponse
    {
        $user = Auth::user();
        $liked = $video->likes()->where('user_id', $user->id)->exists();

        if ($liked) {
            $video->likes()->detach($user->id);
            $video->decrement('likes_count');
            // Unlike is a weak negative signal — don't penalise heavily
            if ($video->user_id !== $user->id) {
                \App\Support\NotifyOnce::retract($video->user, 'new_like', ['user_id' => $user->id, 'video_id' => $video->id]);
            }
        } else {
            $video->likes()->attach($user->id);
            $video->increment('likes_count');

            // Notify seller (existing behaviour)
            if ($video->user_id !== $user->id) {
                try {
                    \App\Support\NotifyOnce::send($video->user, new \App\Notifications\NewLikeNotification($user, $video), 'new_like', ['user_id' => $user->id, 'video_id' => $video->id]);
                } catch (\Throwable) {
                }
            }

            // Record for personalization — like is a medium positive signal
            $this->feedService->recordEvent('video_share', $video, $user->id);
            // (We use 'video_share' weight class for likes to avoid overweighting)
        }

        return response()->json([
            'liked' => !$liked,
            'likes_count' => $video->refresh()->likes_count,
        ]);
    }

    /**
     * POST /api/videos/{video}/save
     *
     * Added: records feed event (save = strong interest signal).
     */


    public function recordView(Request $request, Video $video): JsonResponse
    {
        $validated = $request->validate([
            'watch_seconds' => 'required|integer|min:0',
            'session_id'    => 'nullable|string|max:64',
            'event'         => 'nullable|string|in:skip,complete,rewatch', // new optional field
        ]);
 
        $video->recordView(
            userId:       Auth::id(),
            sessionId:    $validated['session_id'] ?? session()->getId(),
            watchSeconds: $validated['watch_seconds'],
        );
 
        // Determine event from watch behaviour
        $watchSeconds = $validated['watch_seconds'];
        $duration     = $video->duration_seconds ?? 30;
        $watchPct     = $duration > 0 ? ($watchSeconds / $duration) * 100 : 50;
        $explicitEvent = $validated['event'] ?? null;
 
        $feedEvent = match (true) {
            $explicitEvent === 'rewatch'    => 'video_rewatch',
            $explicitEvent === 'skip'       => 'video_skip',
            $explicitEvent === 'complete'   => 'video_complete',
            $watchPct >= 80                 => 'video_complete',  // watched ≥80% = completion
            $watchSeconds < 2               => 'video_skip',      // < 2s = skip
            default                         => null,              // normal view, no special event
        };
 
        if ($feedEvent) {
            $this->feedService->recordEvent(
                event:     $feedEvent,
                video:     $video,
                userId:    Auth::id(),
                sessionId: $validated['session_id'] ?? session()->getId(),
                meta:      ['watch_seconds' => $watchSeconds, 'watch_percent' => $watchPct],
            );
        }
 
        return response()->json(['ok' => true]);
    }

    public function save(Video $video): JsonResponse
    {
        $user  = Auth::user();
        $saved = $video->savedByUsers()->where('user_id', $user->id)->exists();
 
        if ($saved) {
            $video->savedByUsers()->detach($user->id);
            $video->decrement('saves_count');
        } else {
            $video->savedByUsers()->attach($user->id);
            $video->increment('saves_count');
 
            // Save = product wishlist intent — strong commerce signal
            $this->feedService->recordEvent('product_wishlist', $video, $user->id);
        }
 
        return response()->json([
            'saved'       => !$saved,
            'saves_count' => $video->refresh()->saves_count,
        ]);
    }
 

    public function tagProducts(Request $request, Video $video): JsonResponse
    {
        if (Auth::id() !== $video->user_id) {
            return response()->json(['message' => 'Unauthorized.'], 403);
        }

        $validated = $request->validate([
            'product_ids' => 'required|array',
            'product_ids.*' => 'integer|exists:products,id',
        ]);

        $owned = $this->ownedProductIds($validated['product_ids']);
        if (count($owned) !== count(array_unique($validated['product_ids']))) {
            return response()->json(['message' => 'You can only tag your own products.'], 403);
        }

        $video->products()->syncWithoutDetaching(
            collect($validated['product_ids'])
                ->mapWithKeys(fn($id) => [$id => ['sort_order' => 0]])
                ->toArray()
        );

        $video->update(['is_for_sale' => true, 'content_type' => 'shopping']);

        return response()->json(['message' => 'Products tagged.', 'products' => $video->products]);
    }

    public function destroy(Video $video): JsonResponse
    {
        if (Auth::id() !== $video->user_id && !Auth::user()->isAdmin()) {
            return response()->json(['message' => 'Unauthorized.'], 403);
        }

        if ($video->video_url) $this->storageService->delete($video->video_url);
        foreach ((array) $video->photos as $ph) { try { Storage::disk(config('filesystems.default', 'public'))->delete($ph); } catch (\Throwable) {} }
        try {
            Storage::disk(config('filesystems.default', 'public'))->deleteDirectory('overlays/' . $video->ulid);
        } catch (\Throwable) {}
        // A sound extracted from this video stops being offered (videos already using it keep working)
        Sound::where('video_id', $video->id)->update(['is_active' => false]);
        if ($video->thumbnail_url) {
            $this->storageService->delete($video->thumbnail_url);
        }
        $video->delete();

        return response()->json(['message' => 'Video deleted.']);
    }

    public function generateSummary(Video $video, Product $product): JsonResponse
{
    try {
        $hashtags = is_array($video->hashtags)
            ? $video->hashtags
            : json_decode($video->hashtags ?? '[]', true);

        $prompt = "Create an engaging summary for this video not more than 50 words, based on the text details AND what you see in the attached thumbnail image.
CRITICAL INSTRUCTION: Return ONLY the summary itself. No introductory phrases. If there is no video title, description or hashtags check for the product's title, price and description and give a summary on that.

Product Name: {$product->name}
Description: {$product->description}
Price: {$product->price}

Title: {$video->title}
Description: {$video->description}
Hashtags: " . implode(', ', $hashtags);

        $parts = [['text' => $prompt]];

        $thumbnailUrl = $video->thumbnail_url_full;
        if ($thumbnailUrl) {
            $imageData = $this->fetchImageAsBase64($thumbnailUrl);
            if ($imageData) {
                $parts[] = [
                    'inline_data' => [
                        'mime_type' => $imageData['mime'],
                        'data'      => $imageData['base64'],
                    ],
                ];
            }
        }

        $response = Http::timeout(60)->post(
            'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent?key=' . env('GEMINI_API_KEY'),
            ['contents' => [['parts' => $parts]]]
        );

        if ($response->status() === 429) {
            return response()->json(['message' => 'AI limit reached. Try again in a minute.'], 429);
        }

        $content = data_get($response->json(), 'candidates.0.content.parts.0.text');

        if (!$content) {
            return response()->json(['message' => 'Gemini request failed.'], 500);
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


    public function report(Request $request, Video $video): JsonResponse
{
    // Can't report your own video
    if (Auth::id() === $video->user_id) {
        return response()->json(['message' => 'You cannot report your own video.'], 422);
    }

    $request->validate([
        'reason'      => 'required|string|max:200',
        'description' => 'nullable|string|max:500',
    ]);

    \App\Models\Report::upsertReport(
    reporterId: Auth::id(),
    reportedId: $video->user_id,
    reason:     "[Video: {$video->ulid}] {$request->reason}" . ($request->description ? " — {$request->description}" : ''),
    context:    []
);

return response()->json(['message' => 'Report submitted.']);
}
}