<?php

namespace App\Services\Saga;

use App\Enums\PaymentStatus;
use App\Enums\TransactionStatus;
use App\Enums\TransactionType;
use App\Exceptions\BusinessRuleViolationException;
use App\Exceptions\IdempotencyConflictException;
use App\Models\Payment;
use App\Models\PaymentTransaction;
use App\Repositories\Contracts\IdempotencyRepositoryInterface;
use App\Repositories\Contracts\PaymentRepositoryInterface;
use App\Services\Event\OutboxService;
use App\Services\Payment\Gateways\GatewayFactory;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

class InitiatePaymentCommandHandler
{
    protected OutboxService $outboxService;

    public function __construct(
        protected PaymentRepositoryInterface $paymentRepository,
        protected IdempotencyRepositoryInterface $idempotencyRepository,
        protected GatewayFactory $gatewayFactory,
        ?OutboxService $outboxService = null
    ) {
        $this->outboxService = $outboxService ?? app(OutboxService::class);
    }

    /**
     * Handle incoming InitiatePaymentCommand envelope
     * Returns array with status and payment data
     */
    public function handle(array $command): array
    {
        // 1. Envelope validation
        $this->validateEnvelope($command);

        $commandId = (string) $command['commandId'];
        $sagaId = (string) $command['sagaId'];
        $correlationId = (string) $command['correlationId'];
        $payload = (array) $command['payload'];

        // 2. Payload validation
        $this->validatePayload($payload);

        $bookingId = (string) $payload['bookingId'];
        $amountSnapshot = number_format((float) $payload['amountSnapshot'], 2, '.', '');
        $rawMethod = strtoupper((string) $payload['method']);
        $idempotencyKey = (string) $payload['idempotencyKey'];
        $expiresAtRaw = (string) $payload['expiresAt'];

        $expiresAt = Carbon::parse($expiresAtRaw);
        if ($expiresAt->isPast()) {
            throw new BusinessRuleViolationException("ExpiresAt timestamp has already passed: {$expiresAtRaw}");
        }

        $idempotencyTtl = (int) config('payment.idempotency_ttl_seconds', 86400);
        $currentFingerprint = hash('sha256', "{$sagaId}|{$bookingId}|{$amountSnapshot}|{$rawMethod}");

        // 3. Atomic Redis lock + Idempotency Check: prevent duplicate transactions with same sagaId or idempotencyKey
        $lockAcquired = $this->idempotencyRepository->setNx($idempotencyKey, [
            'status' => 'IN_PROGRESS',
            'fingerprint' => $currentFingerprint,
            'sagaId' => $sagaId,
            'bookingId' => $bookingId,
            'createdAt' => now()->toIso8601ZuluString(),
        ], $idempotencyTtl);

        try {
            // A. Check Redis for sagaId
            $cachedSagaPayment = $this->idempotencyRepository->get("idempotency:saga:{$sagaId}");
            if ($cachedSagaPayment && !empty($cachedSagaPayment['paymentId'])) {
                $existingPayment = $this->paymentRepository->findById((string) $cachedSagaPayment['paymentId']);
                if ($existingPayment) {
                    return $this->buildIdempotentResult($existingPayment, $sagaId, $bookingId, $currentFingerprint);
                }
            }

            // B. Check Redis for idempotencyKey when lock was already held
            if (!$lockAcquired) {
                $cachedIdem = $this->idempotencyRepository->get($idempotencyKey);
                if ($cachedIdem) {
                    if (!empty($cachedIdem['fingerprint']) && $cachedIdem['fingerprint'] !== $currentFingerprint) {
                        throw new IdempotencyConflictException('Idempotency conflict: key already used with different parameters');
                    }
                    if (!empty($cachedIdem['paymentId'])) {
                        $existingPayment = $this->paymentRepository->findById((string) $cachedIdem['paymentId']);
                        if ($existingPayment) {
                            return $this->buildIdempotentResult($existingPayment, $sagaId, $bookingId, $currentFingerprint);
                        }
                    }
                }
            }

            // C. Check Database for existing payment with same idempotency_key
            $existingPayment = $this->paymentRepository->findByIdempotencyKey($idempotencyKey);
            if ($existingPayment) {
                return $this->buildIdempotentResult($existingPayment, $sagaId, $bookingId, $currentFingerprint);
            }

            // D. Check Database for existing payment with same booking_id that is active
            $existingBookingPayment = Payment::where('booking_id', $bookingId)
                ->where('idempotency_key', '!=', $idempotencyKey)
                ->whereIn('status', [PaymentStatus::PROCESSING, PaymentStatus::COMPLETED])
                ->first();

            if ($existingBookingPayment) {
                return $this->buildIdempotentResult($existingBookingPayment, $sagaId, $bookingId, $currentFingerprint, true);
            }

            // 4. Atomic creation of Payment session and PaymentTransaction
            $result = DB::transaction(function () use (
                $commandId,
                $sagaId,
                $correlationId,
                $bookingId,
                $amountSnapshot,
                $rawMethod,
                $idempotencyKey,
                $expiresAt,
                $currentFingerprint,
                $idempotencyTtl
            ) {
                /** @var Payment $payment */
                $payment = $this->paymentRepository->create([
                    'booking_id' => $bookingId,
                    'idempotency_key' => $idempotencyKey,
                    'amount' => $amountSnapshot,
                    'method' => $rawMethod,
                    'status' => PaymentStatus::PROCESSING,
                    'expires_at' => $expiresAt,
                ]);

                // Generate payment gateway checkout URL
                $gateway = $this->gatewayFactory->make($rawMethod);
                $checkoutUrl = $gateway->generatePaymentUrl($payment);
                if ($rawMethod === \App\Enums\PaymentMethod::STRIPE->value) {
                    $sessionId = basename((string) parse_url($checkoutUrl, PHP_URL_PATH));
                    if (str_starts_with($sessionId, 'cs_')) {
                        $payment = $this->paymentRepository->update($payment, [
                            'provider_transaction_id' => $sessionId,
                        ]);
                    }
                }

                // Create PaymentTransaction audit record linking saga_id and booking_id
                $this->paymentRepository->logTransaction([
                    'payment_id' => $payment->id,
                    'type' => TransactionType::PAYMENT->value,
                    'amount' => $amountSnapshot,
                    'status' => TransactionStatus::PENDING->value,
                    'provider_transaction_id' => null,
                    'raw_response' => [
                        'sagaId' => $sagaId,
                        'bookingId' => $bookingId,
                        'commandId' => $commandId,
                        'correlationId' => $correlationId,
                        'checkoutUrl' => $checkoutUrl,
                        'action' => 'INITIATE_PAYMENT_COMMAND',
                        'amountSnapshot' => $amountSnapshot,
                        'initiatedAt' => now()->toIso8601ZuluString(),
                    ],
                ]);

                // Record PaymentInitiated outbox event so Booking Saga stores paymentId
                $this->outboxService->recordPaymentInitiated(
                    $payment,
                    $checkoutUrl,
                    $sagaId,
                    $correlationId,
                    $commandId
                );

                // Save mappings in Redis
                $this->idempotencyRepository->set("idempotency:saga:{$sagaId}", ['paymentId' => (string) $payment->id], $idempotencyTtl);
                $this->idempotencyRepository->set("payment:saga:{$payment->id}", ['sagaId' => $sagaId], $idempotencyTtl);
                $this->idempotencyRepository->set($idempotencyKey, [
                    'status' => 'COMPLETED',
                    'fingerprint' => $currentFingerprint,
                    'paymentId' => (string) $payment->id,
                    'sagaId' => $sagaId,
                    'bookingId' => $bookingId,
                ], $idempotencyTtl);

                Log::info("InitiatePaymentCommand processed: created payment {$payment->id} for saga {$sagaId}, booking {$bookingId}");

                return [
                    'success' => true,
                    'isDuplicate' => false,
                    'payment' => $payment,
                    'sagaId' => $sagaId,
                    'bookingId' => $bookingId,
                    'checkoutUrl' => $checkoutUrl,
                ];
            });

            $this->outboxService->flushPendingAfterCommit();

            return $result;
        } catch (\Illuminate\Database\UniqueConstraintViolationException $e) {
            $existingPayment = $this->paymentRepository->findByIdempotencyKey($idempotencyKey)
                ?? Payment::where('booking_id', $bookingId)
                    ->whereIn('status', [PaymentStatus::PROCESSING, PaymentStatus::COMPLETED])
                    ->first();

            if ($existingPayment) {
                return $this->buildIdempotentResult($existingPayment, $sagaId, $bookingId, $currentFingerprint);
            }

            if ($lockAcquired) {
                $this->idempotencyRepository->delete($idempotencyKey);
            }
            throw $e;
        } catch (\Illuminate\Database\QueryException $e) {
            $sqlState = (string) ($e->errorInfo[0] ?? $e->getCode());
            if (in_array($sqlState, ['23505', '23000'], true) || str_contains(strtolower($e->getMessage()), 'unique')) {
                $existingPayment = $this->paymentRepository->findByIdempotencyKey($idempotencyKey)
                    ?? Payment::where('booking_id', $bookingId)
                        ->whereIn('status', [PaymentStatus::PROCESSING, PaymentStatus::COMPLETED])
                        ->first();

                if ($existingPayment) {
                    return $this->buildIdempotentResult($existingPayment, $sagaId, $bookingId, $currentFingerprint);
                }
            }

            if ($lockAcquired) {
                $this->idempotencyRepository->delete($idempotencyKey);
            }
            throw $e;
        } catch (\Throwable $e) {
            if ($lockAcquired) {
                $this->idempotencyRepository->delete($idempotencyKey);
            }
            throw $e;
        }
    }

    protected function buildIdempotentResult(
        Payment $payment,
        string $sagaId,
        string $bookingId,
        string $currentFingerprint,
        bool $allowMethodDiff = false
    ): array {
        $existingAmount = number_format((float) $payment->amount, 2, '.', '');
        $existingFingerprint = hash('sha256', "{$sagaId}|{$payment->booking_id}|{$existingAmount}|{$payment->method->value}");
        if ((string) $payment->booking_id !== $bookingId || (!$allowMethodDiff && $existingFingerprint !== $currentFingerprint)) {
            throw new IdempotencyConflictException('Idempotency conflict: key already used with different parameters');
        }

        $initTx = $payment->transactions()
            ->where('type', TransactionType::PAYMENT->value)
            ->latest('created_at')
            ->first();

        $checkoutUrl = $initTx?->raw_response['checkoutUrl'] ?? '';

        Log::info("InitiatePaymentCommand idempotent replay for saga {$sagaId}, payment {$payment->id}");

        return [
            'success' => true,
            'isDuplicate' => true,
            'payment' => $payment,
            'sagaId' => $sagaId,
            'bookingId' => (string) $payment->booking_id,
            'checkoutUrl' => $checkoutUrl,
        ];
    }

    protected function validateEnvelope(array $command): void
    {
        if (($command['eventType'] ?? '') !== 'InitiatePaymentCommand') {
            throw new BusinessRuleViolationException("Unsupported eventType: " . ($command['eventType'] ?? 'missing'));
        }

        if (empty($command['commandId']) || !Str::isUuid((string) $command['commandId'])) {
            throw new BusinessRuleViolationException('Missing or invalid commandId (must be UUID)');
        }

        if (empty($command['sagaId']) || !Str::isUuid((string) $command['sagaId'])) {
            throw new BusinessRuleViolationException('Missing or invalid sagaId (must be UUID)');
        }

        if (empty($command['correlationId']) || !Str::isUuid((string) $command['correlationId'])) {
            throw new BusinessRuleViolationException('Missing or invalid correlationId (must be UUID)');
        }

        if (empty($command['payload']) || !is_array($command['payload'])) {
            throw new BusinessRuleViolationException('Missing command payload');
        }
    }

    protected function validatePayload(array $payload): void
    {
        if (empty($payload['bookingId']) || !Str::isUuid((string) $payload['bookingId'])) {
            throw new BusinessRuleViolationException('Missing or invalid payload bookingId (must be UUID)');
        }

        if (!isset($payload['amountSnapshot']) || !preg_match('/^[0-9]+(\.[0-9]{1,2})?$/', (string) $payload['amountSnapshot'])) {
            throw new BusinessRuleViolationException('Missing or invalid payload amountSnapshot (must be Money format)');
        }

        $method = strtoupper((string) ($payload['method'] ?? ''));
        if (!in_array($method, ['MOMO', 'STRIPE'], true)) {
            throw new BusinessRuleViolationException("Invalid payment method: {$method}. Supported methods: MOMO, STRIPE.");
        }

        $idempotencyKey = (string) ($payload['idempotencyKey'] ?? '');
        if (strlen($idempotencyKey) < 16 || strlen($idempotencyKey) > 100) {
            throw new BusinessRuleViolationException('Payload idempotencyKey must be between 16 and 100 characters');
        }

        if (empty($payload['expiresAt']) || !strtotime((string) $payload['expiresAt'])) {
            throw new BusinessRuleViolationException('Missing or invalid payload expiresAt date-time');
        }
    }
}
