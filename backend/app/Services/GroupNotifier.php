<?php

namespace App\Services;

use App\Models\NotificationSetting;
use App\Models\User;
use Carbon\CarbonImmutable;

/** Notificações dos grupos (reação, comentário, ultrapassagem, treino novo): respeita preferências e "não perturbe". */
class GroupNotifier
{
    public function __construct(private PushSender $sender, private ReminderPlanner $planner) {}

    /** @param 'group_activity'|'group_overtaken'|'group_posts' $setting */
    public function notify(User $to, string $setting, string $title, string $body, string $url, string $tag): void
    {
        if (! $to->hasModule('groups')) {
            return;
        }
        $s = NotificationSetting::for($to);
        if (! $s->{$setting} || $this->planner->isQuiet($s, CarbonImmutable::now())) {
            return;
        }
        try {
            $this->sender->send($to, ['title' => $title, 'body' => $body, 'url' => $url, 'tag' => $tag]);
        } catch (\Throwable $e) {
            logger()->warning('Notificação de grupo falhou', ['error' => $e->getMessage()]);
        }
    }
}
