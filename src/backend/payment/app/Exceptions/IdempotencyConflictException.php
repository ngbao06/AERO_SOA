<?php

namespace App\Exceptions;

class IdempotencyConflictException extends ApiException
{
    public function __construct(string $message = 'Idempotency key conflict: request parameters do not match original request', array $details = [])
    {
        parent::__construct($message, 'IDEMPOTENCY_CONFLICT', 409, $details);
    }
}
