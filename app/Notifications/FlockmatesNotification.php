<?php

namespace App\Notifications;

use App\Models\User;
use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Notification;

/** Sent to the person who was followed back: you two now follow each other. */
class FlockmatesNotification extends Notification
{
    use Queueable;

    public function __construct(public User $other, public ?int $conversationId = null) {}

    public function via($notifiable): array { return ['database']; }

    public function toDatabase($notifiable): array
    {
        $name = $this->other->name ?: $this->other->username;
        return [
            'type'     => 'flockmates',
            'category' => 'social',
            'title'    => 'New flockmate 🤝',
            'body'     => "You and {$name} are now flockmates 🤝🎉",
            'url'      => "/inbox?user={$this->other->id}",
            'image'    => $this->other->avatar_url,
            'meta'     => ['user_id' => $this->other->id],
        ];
    }
}
