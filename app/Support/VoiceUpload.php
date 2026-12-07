<?php

namespace App\Support;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

/** Voice notes for chats and rooms. Browsers record webm (Chrome/Android), mp4/m4a (Safari/iPhone) or ogg (Firefox). */
class VoiceUpload
{
    private const OK = ['audio/webm', 'video/webm', 'audio/ogg', 'application/ogg', 'audio/mp4', 'video/mp4', 'audio/x-m4a', 'audio/m4a', 'audio/aac', 'audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav', 'audio/3gpp', 'application/octet-stream'];

    public static function looksLikeAudio(UploadedFile $f): bool
    {
        $mime = strtolower((string) $f->getMimeType());
        $ext  = strtolower($f->getClientOriginalExtension());
        return in_array($mime, self::OK, true) || str_starts_with($mime, 'audio/') || in_array($ext, ['webm', 'ogg', 'm4a', 'mp4', 'aac', 'mp3', 'wav', '3gp'], true);
    }

    /** Returns the stored path (resolve to a URL with StorageService::url). */
    public static function store(UploadedFile $f): string
    {
        $ext  = strtolower($f->getClientOriginalExtension()) ?: ($f->guessExtension() ?: 'webm');
        $name = 'voice/' . now()->format('Y/m') . '/' . bin2hex(random_bytes(10)) . '.' . $ext;
        $disk = config('filesystems.default');
        Storage::disk($disk)->put($name, file_get_contents($f->getRealPath()), 'public');
        return $name;
    }
}
