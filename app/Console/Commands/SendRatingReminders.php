<?php

namespace App\Console\Commands;

use App\Models\Order;
use App\Models\Review;
use App\Notifications\RatingReminderNotification;
use Illuminate\Console\Command;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Log;

class SendRatingReminders extends Command
{
    protected $signature   = 'flockr:send-rating-reminders';
    protected $description = 'Send rating reminders to buyers at 24h, 72h, and 7d after delivery';

    
    private array $intervals = [24, 72, 168]; 

    

    public function handle(): int
    {
        $now  = now();
        $sent = 0;

        foreach ($this->intervals as $hours) {

            $windowStart = $now->copy()->subHours($hours)->subMinutes(30);
            $windowEnd   = $now->copy()->subHours($hours)->addMinutes(55);

            $orders = Order::where('status', 'delivered')
                ->whereBetween('delivered_at', [$windowStart, $windowEnd])
                ->where(function ($q) use ($hours) {
                   
                    $q->whereNull('last_rating_reminder_at')
                      ->orWhereRaw(
                         
                          'EXTRACT(EPOCH FROM (? - last_rating_reminder_at)) / 3600 > ?',
                          [now(), $hours * 0.5]
                      );
                })
                ->whereDoesntHave('review') 
                ->with('buyer')
                ->get();

            foreach ($orders as $order) {
              
                if (Review::where('order_id', $order->id)->exists()) {
                    continue;
                }

                try {
                    $order->buyer->notify(new RatingReminderNotification($order));
                    $order->update(['last_rating_reminder_at' => now()]);
                    $sent++;

                    Log::info("RatingReminder: sent {$hours}h reminder", [
                        'order_id' => $order->id,
                        'buyer_id' => $order->buyer_id,
                    ]);
                } catch (\Throwable $e) {
                    Log::error("RatingReminder: failed for order {$order->id}", [
                        'error' => $e->getMessage(),
                    ]);
                }
            }
        }

        $this->info("Sent {$sent} rating reminder(s).");
        return Command::SUCCESS;
    }
}