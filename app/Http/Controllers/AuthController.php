<?php

namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Auth\Events\PasswordReset;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Str;
use Illuminate\Validation\Rules;
use Inertia\Inertia;
use Inertia\Response;
use Laravel\Socialite\Facades\Socialite;

class AuthController extends Controller
{
    public function loginForm(): Response
    {
        return Inertia::render('Auth/Login');
    }

    public function login(Request $request): RedirectResponse
    {
        $credentials = $request->validate([
            'email' => 'required|email',
            'password' => 'required|string',
        ]);

        if (!Auth::attempt($credentials, $request->boolean('remember'))) {
            return back()->withErrors([
                'email' => 'These credentials do not match our records.',
            ])->onlyInput('email');
        }

        $request->session()->regenerate();
        $this->recordLogin($request, Auth::user());   // never lets a logging hiccup turn a good login into a server error
        return $this->redirectByRole(Auth::user());
    }

    public function registerForm(): Response
    {
        return Inertia::render('Auth/Register');
    }

    public function register(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'name' => 'required|string|max:100',
            'username' => ['required', 'string', 'min:3', 'max:15', 'regex:/^[a-zA-Z0-9_.]+$/', 'unique:users,username', function ($a, $v, $fail) { if (in_array(strtolower($v), \App\Services\UsernameService::RESERVED, true)) $fail('That username is reserved.'); }],
            'email' => 'required|email|unique:users,email',
            'phone' => 'nullable|string|max:20|unique:users,phone',
            'password' => ['required', 'confirmed', Rules\Password::defaults()],
            'role' => 'required|in:buyer,seller',
            'birth_month' => 'required|integer|between:1,12',
            'birth_day'   => 'required|integer|between:1,31',
            'birth_year'  => 'required|integer|between:1900,' . now()->year,
            'birthday_public' => 'nullable|boolean',
        ]);

        // Date of birth: must be a real date, and the person must be at least 13
        if (!checkdate((int) $validated['birth_month'], (int) $validated['birth_day'], (int) $validated['birth_year'])) {
            return back()->withErrors(['birth_month' => 'That date does not exist.'])->withInput();
        }
        $dob = \Illuminate\Support\Carbon::create((int) $validated['birth_year'], (int) $validated['birth_month'], (int) $validated['birth_day']);
        if ($dob->age < 13) {
            return back()->withErrors(['birth_year' => 'You must be at least 13 to use Flockr.'])->withInput();
        }

        if (User::withTrashed()->where('username', strtolower($validated['username']))->exists()) {
            return back()->withErrors(['username' => 'That username is taken.'])->withInput();
        }

        // Emails / phones of accounts that were deleted but not purged yet stay reserved.
        // (Guarded with hasColumn so a missing migration can never turn sign-up into a server error.)
        if (\Illuminate\Support\Facades\Schema::hasColumn('users', 'deleted_email')
            && User::withTrashed()->where('deleted_email', $validated['email'])->whereNotNull('deleted_at')->exists()) {
            return back()->withErrors(['email' => 'This email address is not available.'])->withInput();
        }
        if (!empty($validated['phone']) && User::withTrashed()->where('phone', $validated['phone'])->exists()) {
            return back()->withErrors(['phone' => 'This phone number is already registered.'])->withInput();
        }

        $user = User::create([
            'name' => $validated['name'],
            'username' => strtolower($validated['username']),
            'email' => $validated['email'],
            'phone' => $validated['phone'] ?? null,
            'password' => Hash::make($validated['password']),
            'role' => $validated['role'],
        ]);

        if (\App\Support\Birthday::enabled()) {
            \Illuminate\Support\Facades\DB::table('users')->where('id', $user->id)->update([
                'birth_month' => $validated['birth_month'], 'birth_day' => $validated['birth_day'], 'birth_year' => $validated['birth_year'],
                'birthday_public' => $validated['birthday_public'] ?? true, 'birthday_prompt_seen_at' => now(),
            ]);
        }

        // Log in and START A FRESH SESSION FIRST, so everything after this point (job, email) sees the final session id
        Auth::login($user, true);
        $request->session()->regenerate();

        $this->recordLogin($request, $user);

        // Send the 6-digit code. If mail is down the person can still tap "Resend code" on the next page.
        try {
            app(\App\Services\EmailVerificationCodeService::class)->send($user, true);
        } catch (\Throwable $e) {
            \Illuminate\Support\Facades\Log::error('Sign-up verification code failed: ' . $e->getMessage());
        }

        // Verify email first (the OTP page), THEN onboarding
        // After the code: profile picture + welcome, and THEN onboarding
        session([
            'after_verify'  => route('welcome.setup', [], false),
            'after_welcome' => $user->role === 'seller' ? route('seller.onboarding', [], false) : route('buyer.onboarding', [], false),
        ]);
        return redirect()->route('verification.notice');
    }

    private function recordLogin(Request $request, User $user): void
    {
        try {
            \App\Jobs\RecordLoginJob::dispatch($user->id, $request->ip(), $request->userAgent(), $request->session()->getId());
        } catch (\Throwable $e) {
            \Illuminate\Support\Facades\Log::warning('Login record failed: ' . $e->getMessage());
        }
    }

    public function sellerOnboarding(): Response
    {
        if (!Auth::check() || !in_array(Auth::user()->role, ['seller', 'buyer'])) {
            abort(403);
        }

        // Regenerate CSRF token — this is what fixes the 419
        // The session was already regenerated on login/register,
        // but the CSRF token can get stale on redirect chains.
        session()->regenerateToken();

        return Inertia::render('Auth/SellerOnboarding');
    }


    public function sellerOnboardingStore(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'store_name' => 'required|string|max:100',
            'business_type' => 'required|in:individual,registered_business',
            'product_categories' => 'required|array|min:1|max:3',   // ← array now
            'product_categories.*' => 'string|max:100',
            'description' => 'required|string|max:500',
            'location' => 'required|string|max:100',
            'whatsapp' => 'nullable|string|max:20',
            'interests' => 'nullable|array|max:15',
            'interests.*' => 'string|max:100',
            'pickup_street'      => 'nullable|string|max:200',
    'pickup_city'        => 'nullable|string|max:100',
    'pickup_state'       => 'nullable|string|max:100',
    'pickup_state_code'  => 'nullable|string|max:10',
    'pickup_postal_code' => 'nullable|string|max:20',
        ]);

        $user = Auth::user();
        $existing = $user->preferences ?? [];

        $user->update([
            'role' => 'seller',
            'name' => $validated['store_name'],
            'bio' => $validated['description'],
            'location' => $validated['location'],
            'phone' => (!empty($validated['whatsapp']) && !User::withTrashed()->where('phone', $validated['whatsapp'])->where('id', '!=', $user->id)->exists()) ? $validated['whatsapp'] : $user->phone,
            // Store seller store info in preferences
            'preferences' => array_merge($existing, [
                'store_name' => $validated['store_name'],
                'business_type' => $validated['business_type'],
                'product_categories' => $validated['product_categories'],
                'onboarding_completed' => true,
                'onboarding_at' => now()->toISOString(),
            ]),
            'pickup_street'      => $validated['pickup_street']      ?? null,
    'pickup_city'        => $validated['pickup_city']        ?? null,
    'pickup_state'       => $validated['pickup_state']       ?? null,
    'pickup_postal_code' => $validated['pickup_postal_code'] ?? null,
        ]);

        $categoryMap = \App\Models\Category::whereIn('name', $validated['product_categories'])->pluck('id', 'name');
foreach ($validated['product_categories'] as $catLabel) {
    $catId = $categoryMap[$catLabel] ?? null;
    if ($catId) {
        \App\Models\UserInterest::updateOrCreate(
            ['user_id' => $user->id, 'type' => 'category', 'ref_id' => $catId],
            ['score' => 0.6, 'interaction_count' => 1, 'last_interacted_at' => now()]
        );
    }
}

// What the seller likes to watch/shop (same signal buyers give), so their own feed is personalised too
if (!empty($validated['interests'])) {
    foreach (app(\App\Services\CategoryMatcher::class)->match($validated['interests']) as $catId) {
        \App\Models\UserInterest::updateOrCreate(
            ['user_id' => $user->id, 'type' => 'category', 'ref_id' => $catId],
            ['score' => 0.5, 'interaction_count' => 1, 'last_interacted_at' => now()]
        );
    }
}

$categoryIds = app(\App\Services\CategoryMatcher::class)->match($validated['product_categories']);
foreach ($categoryIds as $catId) {
    \App\Models\UserInterest::updateOrCreate(
        ['user_id' => $user->id, 'type' => 'category', 'ref_id' => $catId],
        ['score' => 0.6, 'interaction_count' => 1, 'last_interacted_at' => now()]
    );
}

        return redirect()->route('seller.dashboard')
            ->with('success', 'Welcome to Flockr! Your seller account is ready. 🎉');
    }

    // ── Logout ────────────────────────────────────────────────────────────────

    public function logout(Request $request): RedirectResponse
    {
        Auth::logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();
        return redirect('/');
    }

    // ── Password Reset ────────────────────────────────────────────────────────

    public function forgotForm(): Response
    {
        return Inertia::render('Auth/ForgotPassword');
    }

    public function forgotPassword(Request $request): RedirectResponse
    {
        $request->validate(['email' => 'required|email']);
        $status = Password::sendResetLink($request->only('email'));

        return $status === Password::RESET_LINK_SENT
            ? back()->with('status', 'We\'ve sent a password reset link to your email!')
            : back()->withErrors(['email' => __($status)]);
    }



    public function resetForm(Request $request, string $token): Response
    {
        return Inertia::render('Auth/ResetPassword', [
            'token' => $token,
            'email' => $request->email,
        ]);
    }

    public function resetPassword(Request $request): RedirectResponse
    {
        $request->validate([
            'token' => 'required',
            'email' => 'required|email',
            'password' => ['required', 'confirmed', Rules\Password::defaults()],
        ]);

        $status = Password::reset(
            $request->only('email', 'password', 'password_confirmation', 'token'),
            function (User $user, string $password) {
                $user->forceFill([
                    'password' => Hash::make($password),
                    'remember_token' => Str::random(60),
                ])->save();
                event(new PasswordReset($user));
            }
        );

        return $status === Password::PASSWORD_RESET
            ? redirect()->route('login')->with('status', __($status))
            : back()->withErrors(['email' => __($status)]);
    }

    /** "You're all set!" add a picture, then welcome, then on to onboarding. */
    public function welcomeSetup(): Response
    {
        $u = Auth::user();
        return Inertia::render('Auth/WelcomeSetup', [
            'next' => session('after_welcome') ?: route('home', [], false),
            'me'   => ['username' => $u->username, 'avatar_url' => $u->avatar_url],
        ]);
    }

    public function verifyNotice(): Response|RedirectResponse
    {
        $user = Auth::user();
        if ($user->hasVerifiedEmail()) return redirect(session()->pull('after_verify') ?: route('home'));
        try { $cooldown = app(\App\Services\EmailVerificationCodeService::class)->cooldownLeft($user); }
        catch (\Throwable $e) { $cooldown = 0; }
        return Inertia::render('Auth/VerifyEmail', [
            'status'   => session('status'),
            'email'    => $user->email,
            'cooldown' => $cooldown,
            'skipTo'   => session('after_verify'),   // set right after sign-up: lets them carry on and verify later from the banner
        ]);
    }

public function verify(\Illuminate\Foundation\Auth\EmailVerificationRequest $request): RedirectResponse
{
    if ($request->user()->hasVerifiedEmail()) {
        return redirect()->route('home');
    }

    $request->fulfill();

    return redirect()->route('home')->with('status', 'Email verified! Welcome to Flockr.');
}

/** POST /email/verification-code — always answers JSON with a countdown; never throws. */
public function sendVerification(Request $request): \Illuminate\Http\JsonResponse
{
    $res = app(\App\Services\EmailVerificationCodeService::class)->send($request->user());
    return response()->json($res, 200);
}

/** POST /email/verify-code {code} */
public function verifyCode(Request $request): \Illuminate\Http\JsonResponse
{
    $request->validate(['code' => 'required|string|max:12']);
    $res = app(\App\Services\EmailVerificationCodeService::class)->verify($request->user(), $request->input('code'));
    $to = $res['ok'] ? (session()->pull('after_verify') ?: route('home')) : null;
    return response()->json($res + ['redirect' => $to], $res['ok'] ? 200 : 422);
}

    // Terms of service and privacy policy pages are static, so we can just return Inertia views
    public function terms(): Response
    {
        return Inertia::render('Legal/Terms');
    }

    public function privacy(): Response
    {
        return Inertia::render('Legal/Privacy');
    }

    // ── Social Auth ───────────────────────────────────────────────────────────

    public function redirectToProvider(string $provider): RedirectResponse
    {
        abort_unless(in_array($provider, ['google', 'facebook']), 404);
        return Socialite::driver($provider)->redirect();
    }

    public function handleProviderCallback(string $provider, Request $request): RedirectResponse
    {
        abort_unless(in_array($provider, ['google', 'facebook']), 404);

        try {
            $socialUser = Socialite::driver($provider)->user();
        } catch (\Exception) {
            return redirect()->route('login')
                ->withErrors(['email' => 'Social login failed. Please try again.']);
        }

        $user = User::firstOrCreate(
            ['email' => $socialUser->getEmail()],
            [
                'name' => $socialUser->getName(),
                'username' => $this->generateUsername($socialUser->getName()),
                'password' => Hash::make(Str::random(32)),
                'avatar' => $socialUser->getAvatar(),
                'email_verified_at' => now(),
                'role' => 'buyer',
            ]
        );

        Auth::login($user, remember: true);
        $request->session()->regenerate();
        $this->recordLogin($request, $user);
        return $this->redirectByRole($user);
    }

    private function redirectByRole(User $user): RedirectResponse
    {
        return match ($user->role) {
            'admin' => redirect()->route('admin.dashboard'),
            'seller' => redirect()->route('seller.dashboard'),
            default => redirect()->route('home'),
        };
    }

    private function generateUsername(string $name): string
    {
        $base = strtolower(Str::slug($name, ''));
        $username = $base;
        $i = 1;
        while (User::where('username', $username)->exists()) {
            $username = $base . $i++;
        }
        return $username;
    }
}

