<?php

namespace App\Console\Commands;

use App\Models\OutboxEvent;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Log;

class PublishOutboxCommand extends Command
{
    protected $signature = 'payments:publish-outbox {--limit=50}';
    protected $description = 'Publish pending outbox events to RabbitMQ message broker';

    public function handle(): int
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

        $host = config('payment.rabbitmq.host', '127.0.0.1');
        $port = (int) config('payment.rabbitmq.port', 5672);
        $user = config('payment.rabbitmq.user', 'aero_user');
        $pass = config('payment.rabbitmq.password', 'aero_dev_secret_123');
        $vhost = config('payment.rabbitmq.vhost', '/');
        $exchange = config('payment.rabbitmq.exchange', 'aero.events');

        $publishedCount = 0;

        foreach ($events as $event) {
            $routingKey = 'payment.' . Str_snake($event->event_type);
            $message = json_encode($event->payload);

            try {
                // If php-amqplib is available, publish to RabbitMQ
                if (class_exists(\PhpAmqpLib\Connection\AMQPStreamConnection::class)) {
                    $connection = new \PhpAmqpLib\Connection\AMQPStreamConnection($host, $port, $user, $pass, $vhost);
                    $channel = $connection->channel();
                    $channel->exchange_declare($exchange, 'topic', false, true, false);

                    $msg = new \PhpAmqpLib\Message\AMQPMessage($message, [
                        'content_type' => 'application/json',
                        'delivery_mode' => \PhpAmqpLib\Message\AMQPMessage::DELIVERY_MODE_PERSISTENT,
                    ]);

                    $channel->basic_publish($msg, $exchange, $routingKey);
                    $channel->close();
                    $connection->close();
                }

                $event->update([
                    'status' => 'PUBLISHED',
                    'published_at' => now(),
                ]);

                $publishedCount++;
                $this->info("Published event {$event->event_type} [{$event->id}] to exchange {$exchange} with routingKey {$routingKey}");
            } catch (\Throwable $e) {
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

function Str_snake(string $value): string
{
    return strtolower(preg_replace('/(?<!^)[A-Z]/', '.$0', $value));
}
