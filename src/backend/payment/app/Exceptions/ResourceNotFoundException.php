<?php

namespace App\Exceptions;

class ResourceNotFoundException extends ApiException
{
    public function __construct(string $message = 'Resource not found', array $details = [])
    {
        parent::__construct($message, 'RESOURCE_NOT_FOUND', 404, $details);
    }
}
