<?php

namespace App\Http\Controllers;

use App\Services\StorageService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/** The short "You're all set" steps right after sign-up: add a picture, then a welcome. */
class WelcomeController extends Controller
{
    /** POST /api/welcome/avatar (multipart: avatar) */
    public function avatar(Request $request, StorageService $storage): JsonResponse
    {
        $request->validate(['avatar' => 'required|image|mimes:jpg,jpeg,png,webp|max:5120']);
        $user = Auth::user();
        $user->avatar = $storage->uploadAvatar($request->file('avatar'));
        $user->save();
        return response()->json(['avatar_url' => $user->fresh()->avatar_url]);
    }

    /** POST /api/welcome/done — never show these steps again. */
    public function done(): JsonResponse
    {
        if (Schema::hasColumn('users', 'setup_done_at')) DB::table('users')->where('id', Auth::id())->update(['setup_done_at' => now()]);
        return response()->json(['ok' => true]);
    }
}
