<?php

namespace App\Console\Commands;

use App\Models\OutboxEvent;
use App\Services\RabbitMQ\RabbitMQServiceInterface;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Throwable;

class PublishOutboxCommand extends Command
{
    protected $signature = 'payments:publish-outbox {--limit=50}';
    protected $description = 'Publish pending outbox events to RabbitMQ message broker';

    public function handle(RabbitMQServiceInterface $rabbitMQService): int
    {
        $limit = (int) $this->option('limit');
        $events = OutboxEvent::where('status', 'PENDING')
            ->orderBy('created_at', 'asc')
            ->limit($limit)
            ->get();

        if ($events->isEmpty()) {
            $this->info('No pending outbox events to publish.');
            return 0;
        }

        $this->info("Found {$events->count()} pending outbox events.");

        $exchange = config('payment.rabbitmq.events_exchange', config('payment.rabbitmq.exchange', 'aero.events'));
        $publishedCount = 0;

        foreach ($events as $event) {
            $routingKey = Str::snake($event->event_type, '.');
            $payload = is_array($event->payload) ? $event->payload : json_decode($event->payload, true);

            try {
                $published = $rabbitMQService->publish($exchange, $routingKey, (array) $payload);

                if ($published) {
                    $event->update([
                        'status' => 'PUBLISHED',
                        'published_at' => now(),
                    ]);
                    $publishedCount++;
                    $this->info("Published event {$event->event_type} [{$event->id}] to exchange {$exchange} with routingKey {$routingKey}");
                } else {
                    $event->increment('retry_count');
                    $event->update([
                        'error_message' => 'RabbitMQ broker unreachable; queued for retry',
                    ]);
                }
            } catch (Throwable $e) {
                Log::warning("Failed to publish outbox event {$event->id} to RabbitMQ: " . $e->getMessage());
                $event->increment('retry_count');
                $event->update([
                    'error_message' => $e->getMessage(),
                ]);
            }
        }

        $this->info("Published {$publishedCount}/{$events->count()} events.");
        return 0;
    }
}
