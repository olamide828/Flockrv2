<?php

namespace App\Http\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/** "Chirp: Chill / Savage" — how playful Chirp's replies are for this user. */
class ChirpModeController extends Controller
{
    public function show(): JsonResponse
    {
        $mode = Schema::hasColumn('users', 'chirp_mode') ? (DB::table('users')->where('id', Auth::id())->value('chirp_mode') ?: 'chill') : 'chill';
        return response()->json(['mode' => $mode]);
    }

    public function update(Request $request): JsonResponse
    {
        $request->validate(['mode' => 'required|in:chill,savage']);
        if (!Schema::hasColumn('users', 'chirp_mode')) return response()->json(['message' => 'Run the latest migration first.'], 409);
        DB::table('users')->where('id', Auth::id())->update(['chirp_mode' => $request->mode]);
        return response()->json(['mode' => $request->mode]);
    }
}
