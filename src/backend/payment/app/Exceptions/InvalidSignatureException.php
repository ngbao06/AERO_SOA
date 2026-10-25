<?php

namespace App\Exceptions;

class InvalidSignatureException extends ApiException
{
    public function __construct(string $message = 'Invalid webhook signature or checksum verification failed', array $details = [])
    {
        $errorDetails = empty($details) ? [['field' => 'signature', 'issue' => $message]] : $details;
        parent::__construct($message, 'AUTHENTICATION_REQUIRED', 401, $errorDetails);
    }
}
