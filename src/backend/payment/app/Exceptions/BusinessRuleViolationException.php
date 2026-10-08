<?php

namespace App\Exceptions;

class BusinessRuleViolationException extends ApiException
{
    public function __construct(string $message = 'Business rule violation', array $details = [])
    {
        parent::__construct($message, 'BUSINESS_RULE_VIOLATION', 422, $details);
    }
}
