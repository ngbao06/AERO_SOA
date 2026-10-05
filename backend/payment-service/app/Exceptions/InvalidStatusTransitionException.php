<?php

namespace App\Exceptions;

class InvalidStatusTransitionException extends ApiException
{
    public function __construct(string $message = 'Invalid status transition', array $details = [])
    {
        parent::__construct($message, 'INVALID_STATUS_TRANSITION', 409, $details);
    }
}
