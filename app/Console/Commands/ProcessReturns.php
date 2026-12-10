<?php

namespace App\Console\Commands;

use App\Http\Controllers\ReturnController;
use App\Models\Dispute;
use Illuminate\Console\Command;

class ProcessReturns extends Command
{
    protected $signature = 'returns:process';
    protected $description = 'Send unanswered returns to Flockr after 48h, and close returns the buyer never shipped back';

    public function handle(ReturnController $c): int
    {
        $esc = 0; $exp = 0;
        Dispute::where('type', 'return')->where('return_status', 'awaiting_seller')->where('seller_deadline_at', '<', now())->get()->each(function ($d) use ($c, &$esc) {
            try { $c->escalate($d, '[No response from the seller in time — sent to Flockr to decide]'); $esc++; } catch (\Throwable $e) { report($e); }
        });
        Dispute::where('type', 'return')->where('return_status', 'approved')->where('ship_back_deadline_at', '<', now())->get()->each(function ($d) use (&$exp) {
            try {
                $d->forceFill(['return_status' => 'expired', 'status' => 'closed', 'resolved_at' => now()])->save();
                $d->order->resumeEscrow();
                $exp++;
            } catch (\Throwable $e) { report($e); }
        });
        $this->info("Escalated: {$esc}, expired: {$exp}");
        return self::SUCCESS;
    }
}
