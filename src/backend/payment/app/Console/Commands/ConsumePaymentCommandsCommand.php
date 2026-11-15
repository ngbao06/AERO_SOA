<?php

namespace App\Console\Commands;

use App\Services\Payment\RefundHandler;
use App\Services\RabbitMQ\RabbitMQServiceInterface;
use App\Services\Saga\InitiatePaymentCommandHandler;
use App\Services\Security\SensitiveDataMasker;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Log;
use Throwable;

class ConsumePaymentCommandsCommand extends Command
{
    protected $signature = 'payments:consume-commands
                            {--queue= : Queue name to consume from}
                            {--once : Process a single message and exit}
                            {--limit=0 : Process up to N messages and exit}
                            {--timeout=3 : Timeout in seconds waiting for messages}
                            {--max-retries=3 : Maximum consecutive recovery attempts on transient broker errors in bounded mode}
                            {--retry-sleep=0 : Sleep duration in milliseconds between recovery attempts}';

    protected $description = 'Consume and process incoming Saga commands from RabbitMQ (InitiatePaymentCommand, CancelPaymentCommand, RefundPaymentCommand)';

    protected bool $shouldStop = false;

    public function handle(
        RabbitMQServiceInterface $rabbitMQService,
        InitiatePaymentCommandHandler $initiatePaymentHandler,
        RefundHandler $refundHandler
    ): int {
        $queue = (string) ($this->option('queue') ?: config('payment.rabbitmq.commands_queue', 'payment.commands.queue'));
        $once = (bool) $this->option('once');
        $limit = (int) $this->option('limit');
        $timeout = (int) $this->option('timeout');
        $maxRetries = max(0, (int) $this->option('max-retries'));
        $retrySleepMs = max(0, (int) $this->option('retry-sleep'));
        $isDaemon = !$once && $limit <= 0;

        $this->registerSignalHandlers();

        $this->info("Starting Payment Saga Commands consumer on queue [{$queue}]...");
        if ($once) {
            $this->info('Running in single-message mode (--once).');
        } elseif ($limit > 0) {
            $this->info("Running with limit of {$limit} messages.");
        } else {
            $this->info('Running in resilient daemon mode. Press Ctrl+C to terminate.');
        }

        $totalProcessed = 0;
        $consecutiveFailures = 0;

        while (!$this->shouldStop) {
            try {
                $remainingLimit = $limit > 0 ? max(1, $limit - $totalProcessed) : 0;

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
                        'limit' => $remainingLimit,
                        'timeout' => $timeout,
                    ]
                );

                $totalProcessed += $processed;
                $consecutiveFailures = 0;

                if ($once || ($limit > 0 && $totalProcessed >= $limit) || !$isDaemon) {
                    break;
                }

                // In daemon mode, if consume() returned (e.g. after a transient socket EOF), pause briefly before re-entering
                if (!$this->shouldStop && $retrySleepMs > 0) {
                    usleep($retrySleepMs * 1000);
                } elseif (!$this->shouldStop && !app()->environment('testing')) {
                    usleep(500000);
                } else {
                    break;
                }
            } catch (Throwable $e) {
                $consecutiveFailures++;
                $maskedError = SensitiveDataMasker::maskString($e->getMessage());

                Log::error("Payment command consumer encountered error (attempt {$consecutiveFailures}): {$maskedError}", [
                    'queue' => $queue,
                    'attempt' => $consecutiveFailures,
                ]);
                $this->warn("Consumer error (attempt {$consecutiveFailures}): {$maskedError}");

                if (!$isDaemon && $consecutiveFailures > $maxRetries) {
                    Log::critical("Payment command consumer exceeded max retries ({$maxRetries}). Exiting for supervisor restart.");
                    return self::FAILURE;
                }

                if ($isDaemon && $maxRetries > 0 && $consecutiveFailures > $maxRetries) {
                    Log::critical("Payment daemon consumer exceeded max consecutive failures ({$maxRetries}). Exiting for supervisor restart.");
                    return self::FAILURE;
                }

                if ($retrySleepMs > 0) {
                    usleep($retrySleepMs * 1000);
                }
            }
        }

        $this->info("Consumer finished. Processed {$totalProcessed} message(s).");
        return self::SUCCESS;
    }

    protected function registerSignalHandlers(): void
    {
        if (!function_exists('pcntl_async_signals') || !function_exists('pcntl_signal')) {
            return;
        }

        pcntl_async_signals(true);
        $stopHandler = function (): void {
            $this->shouldStop = true;
            $this->info('Received termination signal, shutting down consumer gracefully...');
        };

        if (defined('SIGTERM')) {
            pcntl_signal(SIGTERM, $stopHandler);
        }
        if (defined('SIGINT')) {
            pcntl_signal(SIGINT, $stopHandler);
        }
    }
}
