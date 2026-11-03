<?php

namespace App\Console\Commands;

use App\Services\Payment\RefundHandler;
use App\Services\RabbitMQ\RabbitMQServiceInterface;
use App\Services\Saga\InitiatePaymentCommandHandler;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Log;

class ConsumePaymentCommandsCommand extends Command
{
    protected $signature = 'payments:consume-commands
                            {--queue= : Queue name to consume from}
                            {--once : Process a single message and exit}
                            {--limit=0 : Process up to N messages and exit}
                            {--timeout=3 : Timeout in seconds waiting for messages}';

    protected $description = 'Consume and process incoming Saga commands from RabbitMQ (InitiatePaymentCommand, CancelPaymentCommand, RefundPaymentCommand)';

    public function handle(
        RabbitMQServiceInterface $rabbitMQService,
        InitiatePaymentCommandHandler $initiatePaymentHandler,
        RefundHandler $refundHandler
    ): int {
        $queue = $this->option('queue') ?: config('payment.rabbitmq.commands_queue', 'payment.commands.queue');
        $once = (bool) $this->option('once');
        $limit = (int) $this->option('limit');
        $timeout = (int) $this->option('timeout');

        $this->info("Starting Payment Saga Commands consumer on queue [{$queue}]...");
        if ($once) {
            $this->info("Running in single-message mode (--once).");
        } elseif ($limit > 0) {
            $this->info("Running with limit of {$limit} messages.");
        } else {
            $this->info("Running in daemon mode. Press Ctrl+C to terminate.");
        }

        $processed = $rabbitMQService->consume(
            $queue,
            function (array $envelope, string $rawBody) use ($initiatePaymentHandler, $refundHandler) {
                $eventType = $envelope['eventType'] ?? 'UNKNOWN';
                $commandId = $envelope['commandId'] ?? 'N/A';
                $sagaId = $envelope['sagaId'] ?? 'N/A';

                $this->info("Received command [{$eventType}] with commandId [{$commandId}], sagaId [{$sagaId}]");

                switch ($eventType) {
                    case 'InitiatePaymentCommand':
                        $result = $initiatePaymentHandler->handle($envelope);
                        $payment = $result['payment'];
                        $isDuplicate = $result['isDuplicate'] ? ' (idempotent replay)' : '';

                        $this->info("Successfully processed InitiatePaymentCommand: paymentId [{$payment->id}]{$isDuplicate}");
                        return true;

                    case 'RefundPaymentCommand':
                        $result = $refundHandler->handleRefundCommand($envelope);
                        $paymentId = $result['paymentId'] ?? $result['payment']->id ?? 'N/A';
                        $refundId = $result['refundId'] ?? $result['refund']->id ?? 'N/A';
                        $isDuplicate = !empty($result['isDuplicate']) ? ' (idempotent replay)' : '';

                        $this->info("Successfully processed RefundPaymentCommand: paymentId [{$paymentId}], refundId [{$refundId}]{$isDuplicate}");
                        return true;

                    case 'CancelPaymentCommand':
                        $result = $refundHandler->handleCancelCommand($envelope);
                        $paymentId = $result['paymentId'] ?? $result['payment']->id ?? 'N/A';
                        $status = $result['status'] ?? 'CANCELLED';
                        $isDuplicate = !empty($result['isDuplicate']) ? ' (idempotent replay)' : '';

                        $this->info("Successfully processed CancelPaymentCommand: paymentId [{$paymentId}], status [{$status}]{$isDuplicate}");
                        return true;

                    default:
                        Log::warning("Received unrecognized or unsupported command eventType [{$eventType}]");
                        $this->warn("Unrecognized command [{$eventType}], skipping.");
                        return true;
                }
            },
            [
                'once' => $once,
                'limit' => $limit,
                'timeout' => $timeout,
            ]
        );

        $this->info("Consumer finished. Processed {$processed} message(s).");
        return 0;
    }
}
