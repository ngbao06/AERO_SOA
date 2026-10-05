<?php

namespace App\Exceptions;

class InvalidSignatureException extends ApiException
{
    public function __construct(string $message = 'Invalid webhook signature or checksum verification failed', array $details = [])
    {
        parent::__construct($message, 'INVALID_CHECKSUM', 401, $details);
    }
}
