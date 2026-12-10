<?php

namespace App\Console\Commands;

use App\Notifications\BirthdayNotification;
use App\Support\Birthday;
use App\Support\NotifyOnce;
use App\Models\User;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

class NotifyBirthdays extends Command
{
    protected $signature = 'birthdays:notify';
    protected $description = "Tell followers about today's birthdays (once per person per year, up to 2000 followers each)";

    public function handle(): int
    {
        $ids = Birthday::todayIds();
        $year = now()->year;
        $sent = 0;
        foreach (User::whereIn('id', $ids)->get() as $person) {
            DB::table('follows')->where('following_id', $person->id)->orderBy('id')->limit(2000)->pluck('follower_id')->chunk(200)->each(function ($chunk) use ($person, $year, &$sent) {
                foreach (User::whereIn('id', $chunk)->get() as $follower) {
                    try {
                        if (NotifyOnce::send($follower, new BirthdayNotification($person, $year), 'birthday', ['user_id' => $person->id, 'year' => $year])) $sent++;
                    } catch (\Throwable $e) { report($e); }
                }
            });
        }
        $this->info("Birthday notifications sent: {$sent}");
        return self::SUCCESS;
    }
}
