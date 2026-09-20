<?php

namespace Database\Factories;

use App\Models\Payment;
use App\Enums\PaymentMethod;
use App\Enums\PaymentStatus;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;
use Carbon\Carbon;

/**
 * @extends \Illuminate\Database\Eloquent\Factories\Factory<\App\Models\Payment>
 */
class PaymentFactory extends Factory
{
    protected $model = Payment::class;

    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        $status = $this->faker->randomElement([
            PaymentStatus::PROCESSING,
            PaymentStatus::COMPLETED,
            PaymentStatus::FAILED,
            PaymentStatus::CANCELLED,
            PaymentStatus::REFUNDED,
        ]);

        return [
            'booking_id' => Str::uuid()->toString(),
            'idempotency_key' => Str::random(40),
            'amount' => $this->faker->randomFloat(2, 500000, 5000000),
            'method' => $this->faker->randomElement([
                PaymentMethod::BANK_TRANSFER,
                PaymentMethod::VNPAY,
                PaymentMethod::MOMO,
            ]),
            'status' => $status,
            'provider_transaction_id' => $status === PaymentStatus::COMPLETED ? 'TXN' . strtoupper(Str::random(10)) : null,
            'expires_at' => Carbon::now()->addMinutes(15),
            'created_at' => clone $createdAt = Carbon::instance($this->faker->dateTimeBetween('-1 year', 'now')),
            'updated_at' => $createdAt,
        ];
    }
}
