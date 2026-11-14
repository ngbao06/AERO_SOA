<?php

namespace App\Services\RabbitMQ;

interface RabbitMQServiceInterface
{
    /**
     * Publish an event or command message to an exchange with a routing key
     */
    public function publish(string $exchange, string $routingKey, array $message): bool;

    /**
     * Consume messages from a queue with a callback
     * Returns the count of processed messages
     */
    public function consume(string $queue, callable $callback, array $options = []): int;

    /**
     * Check if broker is reachable
     */
    public function isConnected(): bool;
}
