<?php

namespace App\Console\Commands;

use App\Enums\PaymentStatus;
use App\Enums\TransactionStatus;
use App\Enums\TransactionType;
use App\Models\Payment;
use App\Repositories\Contracts\PaymentRepositoryInterface;
use App\Services\Event\OutboxService;
use App\Services\Payment\PaymentService;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class ExpirePaymentsCommand extends Command
{
    protected $signature = 'payments:expire';
    protected $description = 'Scan and expire PROCESSING payments that exceeded their TTL, transition to CANCELLED, and record PaymentExpired domain event';

    public function handle(
        PaymentRepositoryInterface $paymentRepository,
        OutboxService $outboxService,
        PaymentService $paymentService
    ): int {
        $expiredPayments = Payment::where('status', PaymentStatus::PROCESSING)
            ->where('expires_at', '<=', now())
            ->lockForUpdate()
            ->get();

        $count = $expiredPayments->count();
        if ($count === 0) {
            $this->info('No expired payments found.');
            return 0;
        }

        $this->info("Found {$count} expired payments to process.");

        foreach ($expiredPayments as $payment) {
            $sagaId = $paymentService->resolveSagaId($payment);

            DB::transaction(function () use ($payment, $paymentRepository, $outboxService, $sagaId) {
                // Update status to CANCELLED according to SRS
                $updatedPayment = $paymentRepository->update($payment, [
                    'status' => PaymentStatus::CANCELLED,
                    'updated_at' => now(),
                ]);

                // Log failed transaction audit
                $paymentRepository->logTransaction([
                    'payment_id' => $updatedPayment->id,
                    'type' => TransactionType::PAYMENT->value,
                    'amount' => $updatedPayment->amount,
                    'status' => TransactionStatus::FAILED->value,
                    'provider_transaction_id' => null,
                    'raw_response' => [
                        'action' => 'PAYMENT_EXPIRED',
                        'sagaId' => $sagaId,
                        'bookingId' => (string) $updatedPayment->booking_id,
                        'reason' => 'Payment TTL expired; cancelled by scheduler',
                        'expiredAt' => now()->toIso8601ZuluString(),
                    ],
                ]);

                // Record domain event in transactional outbox with authoritative sagaId
                $outboxService->recordPaymentExpired($updatedPayment, $sagaId);

                Log::info("Payment {$payment->id} for booking {$payment->booking_id} expired and marked as CANCELLED with PaymentExpired event.");
            });

            $outboxService->flushPendingAfterCommit();
        }

        $this->info("Successfully processed {$count} expired payments.");
        return 0;
    }
}
