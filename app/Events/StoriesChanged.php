<?php

namespace App\Events;

use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcast;
use Illuminate\Foundation\Events\Dispatchable;

/** Someone posted or deleted a story. Their followers refresh their story tray and rings live. */
class StoriesChanged implements ShouldBroadcast
{
    use Dispatchable, InteractsWithSockets;

    /** @param int[] $audienceIds */
    public function __construct(public int $userId, public array $audienceIds) {}

    public function broadcastOn(): array
    {
        return array_map(fn ($id) => new PrivateChannel("App.Models.User.{$id}"), $this->audienceIds);
    }
    public function broadcastAs(): string { return 'StoriesChanged'; }
    public function broadcastWith(): array { return ['user_id' => $this->userId]; }
}
