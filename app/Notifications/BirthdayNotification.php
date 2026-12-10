<?php

namespace App\Notifications;

use App\Models\User;
use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Notification;

/** Sent to people who follow someone whose birthday is today. */
class BirthdayNotification extends Notification
{
    use Queueable;

    public function __construct(public User $birthdayPerson, public int $year) {}

    public function via($notifiable): array { return ['database']; }

    public function toDatabase($notifiable): array
    {
        $name = $this->birthdayPerson->name ?: $this->birthdayPerson->username;
        return [
            'type'     => 'birthday',
            'category' => 'social',
            'title'    => "It's {$name}'s birthday 🎂",
            'body'     => "Say happy birthday to {$name} 🎉",
            'url'      => "/inbox?user={$this->birthdayPerson->id}",
            'image'    => $this->birthdayPerson->avatar_url,
            'meta'     => ['user_id' => $this->birthdayPerson->id, 'year' => $this->year],
        ];
    }
}
