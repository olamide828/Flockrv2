<?php

use App\Http\Controllers\AdminController;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\ArtistSubmissionController;
use App\Http\Controllers\BuyerOnboardingController;
use App\Http\Controllers\CartController;
use App\Http\Controllers\CommunityController;
use App\Http\Controllers\ConversationController;
use App\Http\Controllers\EventController;
use App\Http\Controllers\OrderController;
use App\Http\Controllers\ProductController;
use App\Http\Controllers\SearchController;
use App\Http\Controllers\SellerController;
use App\Http\Controllers\SettingsController;
use App\Http\Controllers\UserController;
use App\Http\Controllers\VideoController;
use Illuminate\Support\Facades\Route;
use App\Http\Controllers\UserDashboardController;
use App\Http\Controllers\FollowController;
use App\Http\Controllers\NotificationController;
use App\Http\Controllers\SubscriptionController;
use App\Http\Controllers\SuspensionController;
use App\Http\Controllers\SoundController;
use App\Http\Controllers\CopyrightController;

// ── Public pages ──────────────────────────────────────────────────────────────
Route::get('/', [VideoController::class, 'index'])->name('home');
Route::get('/explore', [SearchController::class, 'index'])->name('explore');
Route::get('/shop', [ProductController::class, 'shop'])->name('shop');
Route::get('/@{username}/video/{video:ulid}', [VideoController::class, 'show'])->name('videos.show')->withTrashed();  
Route::get('/@{username}/products/{product:slug}', [ProductController::class, 'show'])->name('products.show')->withTrashed();
Route::get('/@{username}', [UserController::class, 'show'])->name('profile.show');
Route::get('/community', [CommunityController::class, 'index'])->name('community');
Route::get('/community/rooms/{room}', [CommunityController::class, 'showRoomPage'])->where('room', '[A-Za-z0-9_-]+')->name('community.room');
Route::get('/community/posts/{post}', [CommunityController::class, 'showPostPage'])->whereNumber('post')->name('community.post');
Route::get('/community/saved', fn () => \Inertia\Inertia::render('Community/SavedPosts'))->middleware('auth')->name('community.saved');
Route::get('/events', [EventController::class, 'indexPage'])->name('events.index');
Route::get('/events/{event}', [EventController::class, 'showPage']);

Route::get('/terms', [AuthController::class, 'terms'])->name('terms');
Route::get('/privacy', [AuthController::class, 'privacy'])->name('privacy');
Route::get('/copyright', [CopyrightController::class, 'page']);
Route::get('/artists/submit', [ArtistSubmissionController::class, 'page'])->name('artist.submit');

Route::get('/@{username}/sound/{ulid}', [SoundController::class, 'page'])->name('sound.show');
Route::get('/sound/from-video/{ulid}', [SoundController::class, 'fromVideo']);
Route::get('/sound/{sound}', [SoundController::class, 'legacy']);

// ── Auth ──────────────────────────────────────────────────────────────────────
Route::middleware('guest')->group(function () {
    Route::get('/login', [AuthController::class, 'loginForm'])->name('login');
    Route::post('/login', [AuthController::class, 'login']);
    Route::get('/register', [AuthController::class, 'registerForm'])->name('register');
    Route::post('/register', [AuthController::class, 'register']);
    Route::get('/forgot-password', [AuthController::class, 'forgotForm'])->name('password.request');
    Route::post('/forgot-password', [AuthController::class, 'forgotPassword'])->name('password.email');
    Route::get('/reset-password/{token}', [AuthController::class, 'resetForm'])->name('password.reset');
    Route::post('/reset-password', [AuthController::class, 'resetPassword'])->name('password.update');

});

Route::post('/logout', [AuthController::class, 'logout'])->middleware('auth')->name('logout');
Route::get('/auth/{provider}', [AuthController::class, 'redirectToProvider']);
Route::get('/auth/{provider}/callback', [AuthController::class, 'handleProviderCallback']);

// ── Authenticated pages ───────────────────────────────────────────────────────
Route::middleware('auth')->group(function () {
    Route::get('/verify-email', [AuthController::class, 'verifyNotice'])->name('verification.notice');
Route::get('/verify-email/{id}/{hash}', [AuthController::class, 'verify'])
    ->middleware('signed')
    ->name('verification.verify');
// Code flow: the 60-second cooldown lives in the service and is answered as JSON (a throttle 429 shows up as a server error)
Route::post('/email/verification-code', [AuthController::class, 'sendVerification'])->middleware('throttle:30,10')->name('verification.send');
Route::post('/email/verification-notification', [AuthController::class, 'sendVerification']);   // old path, same handler
Route::post('/email/verify-code', [AuthController::class, 'verifyCode'])->middleware('throttle:30,10')->name('verification.code');

    Route::get('/suspended', [SuspensionController::class, 'show'])->name('suspended');
Route::post('/suspended/appeal', [SuspensionController::class, 'appeal'])->name('suspended.appeal');

    Route::get('/welcome-setup', [AuthController::class, 'welcomeSetup'])->name('welcome.setup');
    Route::get('/onboarding', [BuyerOnboardingController::class, 'show'])->name('buyer.onboarding');
    Route::post('/onboarding', [BuyerOnboardingController::class, 'store'])->name('buyer.onboarding.store');
    Route::post('/onboarding/skip', [BuyerOnboardingController::class, 'skip'])->name('buyer.onboarding.skip');

    Route::get('/community/rooms/join/{code}', [CommunityController::class, 'joinInviteRedirect'])
        ->name('community.room.invite');

Route::get('/{roomSlug}/@{username}/media/{messageId}', [CommunityController::class, 'showRoomMedia'])
    ->where('messageId', '[0-9]+')
    ->name('room.media.show');

    // Anyone logged in can upload (sellers get product tagging; everyone else picks Fun/Haul/Review)
    Route::get('/upload', [VideoController::class, 'create'])->name('upload');
    Route::redirect('/seller/upload', '/upload');

    Route::get('/dashboard', [UserDashboardController::class, 'index'])
    ->middleware('role:buyer');

    Route::get('/@{username}/followers', [FollowController::class, 'followers'])
        ->name('profile.followers');

    Route::get('/@{username}/following', [FollowController::class, 'following'])
        ->name('profile.following');

    Route::get('/profile', [UserController::class, 'edit'])->name('profile');
    Route::get('/inbox', [ConversationController::class, 'index'])->name('inbox');
    Route::get('/inbox/requests', [ConversationController::class, 'requestsPage'])->name('inbox.requests');

    Route::get('/orders', [OrderController::class, 'index'])->name('orders.index');
    Route::get('/orders/success', [OrderController::class, 'success'])->name('orders.success');
    Route::get('/orders/callback', [OrderController::class, 'paystackCallback'])->name('orders.callback');
    Route::get('/orders/{order}', [OrderController::class, 'show'])->name('orders.show');
    Route::get('/seller/repay/callback', [\App\Http\Controllers\ReturnController::class, 'repayCallback']);
    Route::get('/orders/{order}/tracking', [OrderController::class, 'tracking'])->name('orders.tracking');

    Route::get('/settings/profile', [SettingsController::class, 'profile'])->name('settings.profile');
    Route::post('/settings/profile', [SettingsController::class, 'updateProfile']);
    Route::post('/settings/password', [SettingsController::class, 'updatePassword']);
    Route::post('/settings/bank', [SettingsController::class, 'updateBank']);
    Route::patch('/settings/notifications', [SettingsController::class, 'updateNotifications']);
    Route::get('/cart', [CartController::class, 'index'])->name('cart');
    Route::get('/notifications', [NotificationController::class, 'index'])->name('notifications');

    // Seller onboarding — no role middleware (user IS seller but not yet set up)
    Route::get('/seller/onboarding', [AuthController::class, 'sellerOnboarding'])->name('seller.onboarding');
    Route::post('/seller/onboarding', [AuthController::class, 'sellerOnboardingStore']);

    Route::get('/subscriptions/plans', [SubscriptionController::class, 'plans'])->name('subscriptions.plans');
    Route::post('/subscriptions/checkout', [SubscriptionController::class, 'checkout'])->name('subscriptions.checkout');
    Route::get('/subscriptions/callback', [SubscriptionController::class, 'callback'])->name('subscriptions.callback');

    Route::middleware('role:seller')->prefix('seller')->name('seller.')->group(function () {
        Route::get('/dashboard', [SellerController::class, 'dashboard'])->name('dashboard');
        Route::get('/analytics', [SellerController::class, 'analytics'])->name('analytics');
        Route::get('/videos', [SellerController::class, 'videos'])->name('videos');
        Route::get('/products', [SellerController::class, 'products'])->name('products');
        Route::get('/products/create', [ProductController::class, 'create'])->name('products.create');
        Route::get('/products/{product}/edit', [ProductController::class, 'edit'])->name('products.edit');
        Route::get('/orders', [SellerController::class, 'orders'])->name('orders');
        Route::get('/payouts', [SellerController::class, 'payouts'])->name('payouts');
        Route::get('/settings', [SellerController::class, 'settings'])->name('settings');
        Route::inertia('/events/{event}/results', 'Seller/EventResults')->name('event-results');
    });

    // Admin pages: new kit pages live in routes/admin_web.php (dashboard, analytics, users, orders/{id}, system, audit …).
    // Pages not yet redesigned keep their old routes here.
    Route::middleware('role:admin')->prefix('admin')->name('admin.legacy.')->group(function () {
        Route::get('/support-tickets', [AdminController::class, 'supportTickets'])->name('support-tickets');
        Route::get('/music',           [\App\Http\Controllers\AdminMusicController::class, 'page'])->name('music');
    });
});

require __DIR__.'/admin_web.php';

// composer dump-autoload
// php artisan optimize:clear
// php artisan route:list
// Champion badge picture of an event (redirects to the admin-uploaded image, or the default badge)
Route::get('/badge-image/{event}', [\App\Http\Controllers\EventController::class, 'badgeImage']);
