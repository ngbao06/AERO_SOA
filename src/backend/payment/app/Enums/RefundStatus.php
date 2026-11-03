<?php

namespace App\Enums;

enum RefundStatus: string
{
    case PENDING = 'PENDING';
    case COMPLETED = 'COMPLETED';
    case REFUNDED = 'REFUNDED';
    case FAILED = 'FAILED';
}
