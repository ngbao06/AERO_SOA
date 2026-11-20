<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use App\Models\Payment;
use App\Models\PaymentTransaction;
use App\Enums\PaymentMethod;
use App\Enums\PaymentStatus;
use App\Enums\TransactionType;
use App\Enums\TransactionStatus;

class PaymentSeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        // 1. Seed completed payment (clean up prior refunds if re-seeding)
        \App\Models\Refund::where('payment_id', 'ce1b2c3d-0000-0000-0000-000000000001')->delete();
        Payment::updateOrCreate(
            ['id' => 'ce1b2c3d-0000-0000-0000-000000000001'],
            [
                'booking_id' => 'b1b2c3d4-0000-0000-0000-000000000001',
                'idempotency_key' => 'idem-ce1b2c3d-000000000001',
                'amount' => 1500000.00,
                'method' => PaymentMethod::STRIPE,
                'status' => PaymentStatus::COMPLETED,
                'provider_transaction_id' => 'STRIPE-PI-100001',
                'expires_at' => now()->addSeconds(300),
            ]
        );

        PaymentTransaction::updateOrCreate(
            ['id' => 'cf1b2c3d-0000-0000-0000-000000000001'],
            [
                'payment_id' => 'ce1b2c3d-0000-0000-0000-000000000001',
                'type' => TransactionType::PAYMENT,
                'amount' => 1500000.00,
                'status' => TransactionStatus::SUCCESS,
                'provider_transaction_id' => 'STRIPE-PI-100001',
                'raw_response' => ['status' => 'succeeded', 'message' => 'Success'],
            ]
        );

        // 2. Seed processing payment
        Payment::updateOrCreate(
            ['id' => 'ce1b2c3d-0000-0000-0000-000000000002'],
            [
                'booking_id' => 'b1b2c3d4-0000-0000-0000-000000000002',
                'idempotency_key' => 'idem-ce1b2c3d-000000000002',
                'amount' => 1500000.00,
                'method' => PaymentMethod::MOMO,
                'status' => PaymentStatus::PROCESSING,
                'provider_transaction_id' => null,
                'expires_at' => now()->addSeconds(300),
            ]
        );
    }
}
