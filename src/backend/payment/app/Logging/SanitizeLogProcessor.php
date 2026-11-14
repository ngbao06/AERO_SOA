<?php

namespace App\Logging;

use App\Services\Security\SensitiveDataMasker;
use Illuminate\Log\Logger as IlluminateLogger;
use Monolog\Logger as MonologLogger;
use Monolog\LogRecord;

/**
 * Monolog Processor & Laravel Log Tap that automatically masks financial and
 * customer PII data in all payment-service log messages, context, and extra metadata.
 */
class SanitizeLogProcessor
{
    /**
     * Handle both Laravel 'tap' registration (receiving Illuminate\Log\Logger)
     * and Monolog processor invocation (receiving Monolog\LogRecord or array).
     *
     * @param IlluminateLogger|MonologLogger|LogRecord|array<string, mixed> $target
     * @return LogRecord|array<string, mixed>|void
     */
    public function __invoke(mixed $target)
    {
        if ($target instanceof IlluminateLogger) {
            $monolog = $target->getLogger();
            if ($monolog instanceof MonologLogger) {
                $this->attachToMonolog($monolog);
            }
            return;
        }

        if ($target instanceof MonologLogger) {
            $this->attachToMonolog($target);
            return;
        }

        if ($target instanceof LogRecord) {
            return $target->with(
                message: SensitiveDataMasker::maskString($target->message),
                context: SensitiveDataMasker::maskArray($target->context),
                extra: SensitiveDataMasker::maskArray($target->extra)
            );
        }

        if (is_array($target)) {
            if (isset($target['message']) && is_string($target['message'])) {
                $target['message'] = SensitiveDataMasker::maskString($target['message']);
            }
            if (isset($target['context']) && is_array($target['context'])) {
                $target['context'] = SensitiveDataMasker::maskArray($target['context']);
            }
            if (isset($target['extra']) && is_array($target['extra'])) {
                $target['extra'] = SensitiveDataMasker::maskArray($target['extra']);
            }
            return $target;
        }
    }

    public function attachToMonolog(MonologLogger $monolog): void
    {
        foreach ($monolog->getProcessors() as $existing) {
            if ($existing instanceof self) {
                return;
            }
        }

        $monolog->pushProcessor($this);
    }
}
