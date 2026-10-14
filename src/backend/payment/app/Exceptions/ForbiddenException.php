<?php

namespace App\Exceptions;

class ForbiddenException extends ApiException
{
    public function __construct(string $message = 'Access denied', array $details = [])
    {
        parent::__construct($message, 'ACCESS_DENIED', 403, $details);
    }
}
