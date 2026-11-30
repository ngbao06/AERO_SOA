<?php

namespace App\Services\RabbitMQ;

use Illuminate\Support\Facades\Log;
use Throwable;

class RabbitMQService implements RabbitMQServiceInterface
{
    protected ?object $connection = null;
    protected ?object $channel = null;

    /** Publish a message to the canonical Saga event exchange. */
    public function publish(string $exchange, string $routingKey, array $message): bool
    {
        $payloadJson = json_encode($message, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
        $targetExchanges = $this->resolvePublishExchanges($exchange);

        // 1. Try PECL ext-amqp (available inside container)
        if (extension_loaded('amqp') && class_exists(\AMQPConnection::class)) {
            try {
                $conn = $this->getExtAmqpConnection();
                $channel = new \AMQPChannel($conn);
                $publishedAny = false;

                foreach ($targetExchanges as $targetExchange) {
                    $amqpExchange = new \AMQPExchange($channel);
                    $amqpExchange->setName($targetExchange);
                    $amqpExchange->setType(AMQP_EX_TYPE_TOPIC);
                    $amqpExchange->setFlags(AMQP_DURABLE);
                    try {
                        $amqpExchange->declareExchange();
                    } catch (Throwable) {
                        // Exchange may already be pre-declared by definitions.json
                    }

                    $success = $amqpExchange->publish(
                        $payloadJson,
                        $routingKey,
                        AMQP_NOPARAM,
                        [
                            'content_type' => 'application/json',
                            'delivery_mode' => 2, // persistent
                        ]
                    );

                    if ($success) {
                        $publishedAny = true;
                        Log::info("Published message to RabbitMQ exchange [{$targetExchange}] with routing key [{$routingKey}]");
                    }
                }

                if ($publishedAny) {
                    return true;
                }
            } catch (Throwable $e) {
                Log::warning("ext-amqp publish failed: " . $e->getMessage());
            }
        }

        // 2. Try php-amqplib if installed
        if (class_exists(\PhpAmqpLib\Connection\AMQPStreamConnection::class)) {
            try {
                $host = (string) config('payment.rabbitmq.host', '127.0.0.1');
                $port = (int) config('payment.rabbitmq.port', 5672);
                $user = (string) config('payment.rabbitmq.user', 'aero_admin');
                $pass = (string) config('payment.rabbitmq.password', '');
                $vhost = (string) config('payment.rabbitmq.vhost', '/');

                $streamConn = new \PhpAmqpLib\Connection\AMQPStreamConnection($host, $port, $user, $pass, $vhost);
                $streamChannel = $streamConn->channel();

                $msg = new \PhpAmqpLib\Message\AMQPMessage($payloadJson, [
                    'content_type' => 'application/json',
                    'delivery_mode' => \PhpAmqpLib\Message\AMQPMessage::DELIVERY_MODE_PERSISTENT,
                ]);

                foreach ($targetExchanges as $targetExchange) {
                    $streamChannel->exchange_declare($targetExchange, 'topic', false, true, false);
                    $streamChannel->basic_publish($msg, $targetExchange, $routingKey);
                    Log::info("Published message via php-amqplib to [{$targetExchange}] with routing key [{$routingKey}]");
                }

                $streamChannel->close();
                $streamConn->close();

                return true;
            } catch (Throwable $e) {
                Log::warning("php-amqplib publish failed: " . $e->getMessage());
            }
        }

        Log::info("RabbitMQ broker not directly reachable; message queued in transactional outbox for routingKey [{$routingKey}]");
        return false;
    }

    /** Consume messages from the canonical Saga command exchange. */
    public function consume(string $queue, callable $callback, array $options = []): int
    {
        $once = (bool) ($options['once'] ?? false);
        $limit = (int) ($options['limit'] ?? 0);
        $processed = 0;
        $commandExchanges = $this->resolveCommandExchanges();
        $commandRoutingKey = (string) config('payment.rabbitmq.commands_routing_key', 'payment.command.*');

        if (extension_loaded('amqp') && class_exists(\AMQPConnection::class)) {
            try {
                $conn = $this->getExtAmqpConnection();
                $channel = new \AMQPChannel($conn);
                $amqpQueue = new \AMQPQueue($channel);
                $amqpQueue->setName($queue);
                $amqpQueue->setFlags(AMQP_DURABLE);

                foreach ($commandExchanges as $cmdExchangeName) {
                    try {
                        $cmdExchange = new \AMQPExchange($channel);
                        $cmdExchange->setName($cmdExchangeName);
                        $cmdExchange->setType(AMQP_EX_TYPE_TOPIC);
                        $cmdExchange->setFlags(AMQP_DURABLE);
                        $cmdExchange->declareExchange();
                        $amqpQueue->bind($cmdExchangeName, $commandRoutingKey);
                    } catch (Throwable) {
                        // Ignore if exchange/binding already managed by broker definitions
                    }
                }

                while (true) {
                    $envelope = $amqpQueue->get(AMQP_NOPARAM);
                    if ($envelope) {
                        $rawBody = $envelope->getBody();
                        $decoded = json_decode($rawBody, true);

                        try {
                            if (!is_array($decoded)) {
                                throw new \InvalidArgumentException('Corrupted non-JSON message received');
                            }

                            $result = $callback($decoded, $rawBody);
                            if ($result !== false) {
                                $amqpQueue->ack($envelope->getDeliveryTag());
                                $processed++;
                            } else {
                                $amqpQueue->nack($envelope->getDeliveryTag(), AMQP_REQUEUE);
                            }
                        } catch (\App\Exceptions\BusinessRuleViolationException | \App\Exceptions\IdempotencyConflictException | \InvalidArgumentException $e) {
                            Log::warning("Command validation rejected, routing to DLQ: " . $e->getMessage());
                            $amqpQueue->nack($envelope->getDeliveryTag(), AMQP_NOPARAM); // Do not requeue -> DLQ
                        } catch (Throwable $e) {
                            Log::error("Consumer error handling message: " . $e->getMessage());
                            $amqpQueue->nack($envelope->getDeliveryTag(), AMQP_REQUEUE);
                        }

                        if ($once || ($limit > 0 && $processed >= $limit)) {
                            break;
                        }
                    } else {
                        if ($once || $limit > 0) {
                            break;
                        }
                        usleep(500000); // 500ms sleep in daemon mode when queue empty
                    }
                }

                return $processed;
            } catch (Throwable $e) {
                Log::error("ext-amqp consume error: " . $e->getMessage());
                return $processed;
            }
        }

        if (class_exists(\PhpAmqpLib\Connection\AMQPStreamConnection::class)) {
            try {
                $host = (string) config('payment.rabbitmq.host', '127.0.0.1');
                $port = (int) config('payment.rabbitmq.port', 5672);
                $user = (string) config('payment.rabbitmq.user', 'aero_admin');
                $pass = (string) config('payment.rabbitmq.password', '');
                $vhost = (string) config('payment.rabbitmq.vhost', '/');

                $streamConn = new \PhpAmqpLib\Connection\AMQPStreamConnection($host, $port, $user, $pass, $vhost);
                $streamChannel = $streamConn->channel();

                foreach ($commandExchanges as $cmdExchangeName) {
                    try {
                        $streamChannel->exchange_declare($cmdExchangeName, 'topic', false, true, false);
                        $streamChannel->queue_bind($queue, $cmdExchangeName, $commandRoutingKey);
                    } catch (Throwable) {
                        // Ignore if already declared/bound
                    }
                }

                $consumerTag = 'payment_consumer_' . getmypid();
                $streamChannel->basic_consume(
                    $queue,
                    $consumerTag,
                    false,
                    false, // manual ACK
                    false,
                    false,
                    function (\PhpAmqpLib\Message\AMQPMessage $msg) use ($callback, &$processed, $once, $limit, $streamChannel) {
                        $rawBody = $msg->body;
                        $decoded = json_decode($rawBody, true);

                        try {
                            if (!is_array($decoded)) {
                                throw new \InvalidArgumentException('Corrupted non-JSON message received');
                            }

                            $result = $callback($decoded, $rawBody);
                            if ($result !== false) {
                                $msg->ack();
                                $processed++;
                            } else {
                                $msg->nack(true);
                            }
                        } catch (\App\Exceptions\BusinessRuleViolationException | \App\Exceptions\IdempotencyConflictException | \InvalidArgumentException $e) {
                            Log::warning("Command validation rejected, routing to DLQ: " . $e->getMessage());
                            $msg->nack(false); // Do not requeue -> DLQ
                        } catch (Throwable $e) {
                            Log::error("Consumer error handling message: " . $e->getMessage());
                            $msg->nack(true);
                        }

                        if ($once || ($limit > 0 && $processed >= $limit)) {
                            $streamChannel->basic_cancel($msg->getConsumerTag());
                        }
                    }
                );

                while ($streamChannel->is_consuming()) {
                    try {
                        $streamChannel->wait(null, false, (int) ($options['timeout'] ?? 3));
                    } catch (\PhpAmqpLib\Exception\AMQPTimeoutException) {
                        // An idle queue is normal for a long-running consumer. Returning here
                        // makes the container supervisor restart the worker and leaks/bounces
                        // consumer connections in RabbitMQ.
                        if ($once || $limit > 0) {
                            break;
                        }

                        continue;
                    }
                    if ($once || ($limit > 0 && $processed >= $limit)) {
                        break;
                    }
                }

                $streamChannel->close();
                $streamConn->close();

                return $processed;
            } catch (Throwable $e) {
                Log::error("php-amqplib consume error: " . $e->getMessage());
                return $processed;
            }
        }

        Log::info("No active AMQP driver found on platform; consume ended with 0 messages");
        return 0;
    }

    /** @return array<int, string> */
    public function resolvePublishExchanges(string $exchange): array
    {
        return [(string) config('payment.rabbitmq.events_exchange', 'aero.saga.events')];
    }

    /** @return array<int, string> */
    public function resolveCommandExchanges(): array
    {
        return [(string) config('payment.rabbitmq.commands_exchange', 'aero.saga.commands')];
    }

    /**
     * Check if RabbitMQ broker is connected
     */
    public function isConnected(): bool
    {
        $host = (string) config('payment.rabbitmq.host', '127.0.0.1');
        $port = (int) config('payment.rabbitmq.port', 5672);

        $fp = @fsockopen($host, $port, $errno, $errstr, 1.5);
        if ($fp) {
            fclose($fp);
            return true;
        }

        return false;
    }

    protected function getExtAmqpConnection(): \AMQPConnection
    {
        if ($this->connection && $this->connection->isConnected()) {
            return $this->connection;
        }

        $host = (string) config('payment.rabbitmq.host', '127.0.0.1');
        $port = (int) config('payment.rabbitmq.port', 5672);
        $user = (string) config('payment.rabbitmq.user', 'aero_admin');
        $pass = (string) config('payment.rabbitmq.password', '');
        $vhost = (string) config('payment.rabbitmq.vhost', '/');

        $this->connection = new \AMQPConnection([
            'host' => $host,
            'port' => $port,
            'vhost' => $vhost,
            'login' => $user,
            'password' => $pass,
            'connect_timeout' => 3,
            'read_timeout' => 3,
            'write_timeout' => 3,
        ]);

        $this->connection->connect();
        return $this->connection;
    }
}
