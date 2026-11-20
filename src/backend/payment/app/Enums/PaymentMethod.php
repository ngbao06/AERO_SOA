<?php

namespace App\Enums;

enum PaymentMethod: string
{
    case MOMO = 'MOMO';
    case STRIPE = 'STRIPE';
}
