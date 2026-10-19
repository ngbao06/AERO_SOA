<?php

namespace App\Exceptions;

class ForbiddenException extends ApiException
{
    public function __construct(string $message = 'Access denied', array $details = [])
    {
        parent::__construct($message, 'FORBIDDEN', 403, $details);
    }
}
