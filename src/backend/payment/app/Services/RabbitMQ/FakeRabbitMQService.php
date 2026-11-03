<?php

namespace App\Services\RabbitMQ;

use PHPUnit\Framework\Assert as PHPUnit;

class FakeRabbitMQService implements RabbitMQServiceInterface
{
    /** @var array<int, array{exchange: string, routingKey: string, message: array}> */
    protected array $published = [];

    /** @var array<string, array<int, array>> */
    protected array $queues = [];

    protected bool $connected = true;

    public function publish(string $exchange, string $routingKey, array $message): bool
    {
        $this->published[] = [
            'exchange' => $exchange,
            'routingKey' => $routingKey,
            'message' => $message,
        ];

        return true;
    }

    public function consume(string $queue, callable $callback, array $options = []): int
    {
        $once = (bool) ($options['once'] ?? false);
        $limit = (int) ($options['limit'] ?? 0);
        $processed = 0;

        if (empty($this->queues[$queue])) {
            return 0;
        }

        while (!empty($this->queues[$queue])) {
            $msg = array_shift($this->queues[$queue]);
            $rawBody = json_encode($msg);

            $result = $callback($msg, $rawBody);
            if ($result !== false) {
                $processed++;
            }

            if ($once || ($limit > 0 && $processed >= $limit)) {
                break;
            }
        }

        return $processed;
    }

    public function isConnected(): bool
    {
        return $this->connected;
    }

    public function setConnected(bool $connected): self
    {
        $this->connected = $connected;
        return $this;
    }

    public function pushMessage(string $queue, array $message): self
    {
        if (!isset($this->queues[$queue])) {
            $this->queues[$queue] = [];
        }
        $this->queues[$queue][] = $message;

        return $this;
    }

    public function pushToQueue(string $queue, array $message): self
    {
        return $this->pushMessage($queue, $message);
    }

    public function assertNothingPublished(?string $routingKey = null): void
    {
        $this->assertPublishedCount(0, $routingKey);
    }

    public function getPublished(?string $routingKey = null): array
    {
        if ($routingKey === null) {
            return $this->published;
        }

        return array_values(array_filter($this->published, function ($item) use ($routingKey) {
            return $item['routingKey'] === $routingKey;
        }));
    }

    public function assertPublished(string $routingKey, ?callable $callback = null): void
    {
        $matching = $this->getPublished($routingKey);
        PHPUnit::assertNotEmpty($matching, "No event was published with routing key [{$routingKey}].");

        if ($callback !== null) {
            $found = false;
            foreach ($matching as $item) {
                if ($callback($item['message'], $item['exchange'])) {
                    $found = true;
                    break;
                }
            }
            PHPUnit::assertTrue($found, "An event was published with routing key [{$routingKey}], but failed the verification callback.");
        }
    }

    public function assertPublishedCount(int $count, ?string $routingKey = null): void
    {
        $matching = $this->getPublished($routingKey);
        PHPUnit::assertCount($count, $matching, "Expected {$count} events published" . ($routingKey ? " with routing key [{$routingKey}]" : "") . ", found " . count($matching));
    }

    public function reset(): void
    {
        $this->published = [];
        $this->queues = [];
        $this->connected = true;
    }
}
