<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;
use App\Console\Commands\ConsumePaymentCommandsCommand;
use App\Console\Commands\ExpirePaymentsCommand;
use App\Console\Commands\PublishOutboxCommand;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// Ensure worker command class is loaded alongside scheduled commands
class_exists(ConsumePaymentCommandsCommand::class);

// Schedule active expiration reconciliation for PROCESSING payments
Schedule::command(ExpirePaymentsCommand::class)->everyMinute()->withoutOverlapping();

// Schedule outbox events publisher to RabbitMQ
Schedule::command(PublishOutboxCommand::class)->everyMinute()->withoutOverlapping();
