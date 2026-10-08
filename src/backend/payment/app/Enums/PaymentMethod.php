<?php

namespace App\Enums;

enum PaymentMethod: string
{
    case BANK_TRANSFER = 'BANK_TRANSFER';
    case VNPAY = 'VNPAY';
    case MOMO = 'MOMO';
}
