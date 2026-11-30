<?php

namespace Tests\Unit;

use App\Enums\PaymentMethod;
use App\Enums\PaymentStatus;
use App\Logging\SanitizeLogProcessor;
use App\Models\OutboxEvent;
use App\Models\Payment;
use App\Models\PaymentTransaction;
use App\Services\Payment\PaymentService;
use App\Services\RabbitMQ\FakeRabbitMQService;
use App\Services\RabbitMQ\RabbitMQServiceInterface;
use App\Services\Security\SensitiveDataMasker;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Str;
use Monolog\Level;
use Monolog\LogRecord;
use Tests\TestCase;

class Sprint7SecurityAndOptimizationTest extends TestCase
{
    use RefreshDatabase;

    public function test_dockerfile_opcache_and_worker_restart_configs_meet_sprint7_deliverables(): void
    {
        $basePath = base_path();
        $dockerfile = (string) file_get_contents($basePath . '/Dockerfile');
        $opcacheIni = (string) file_get_contents($basePath . '/docker/opcache.ini');
        $entrypointSh = (string) file_get_contents($basePath . '/docker/entrypoint.sh');

        // 1. Dockerfile installs opcache & pcntl and caches Laravel config/routes
        $this->assertStringContainsString('opcache', $dockerfile);
        $this->assertStringContainsString('pcntl', $dockerfile);
        $this->assertStringContainsString('FROM payment-fpm AS payment-worker', $dockerfile);
        $this->assertStringContainsString('USER www-data', $dockerfile);
        $this->assertStringContainsString('payments:consume-commands', $dockerfile);
        $this->assertStringContainsString('php artisan config:cache', $dockerfile);
        $this->assertStringContainsString('php artisan route:cache', $dockerfile);

        // 2. OPcache INI enables OPcache and hardens PHP exposure
        $this->assertStringContainsString('opcache.enable=1', $opcacheIni);
        $this->assertStringContainsString('opcache.enable_cli=1', $opcacheIni);
        $this->assertStringContainsString('expose_php=Off', $opcacheIni);
        $this->assertStringContainsString('display_errors=Off', $opcacheIni);

        // 3. Entrypoint configures automatic worker restart on failure
        $this->assertStringContainsString('payments:consume-commands', $entrypointSh);
        $this->assertStringContainsString('php artisan config:cache', $entrypointSh);
        $this->assertStringContainsString('php artisan route:cache', $entrypointSh);
        $this->assertStringContainsString('Restarting in 2 seconds', $entrypointSh);
    }

    public function test_all_routes_are_controller_backed_and_compatible_with_artisan_route_cache(): void
    {
        $routes = Route::getRoutes()->getRoutes();
        $this->assertNotEmpty($routes);

        foreach ($routes as $route) {
            $action = $route->getAction();
            $uses = $action['uses'] ?? null;

            $this->assertFalse(
                $uses instanceof \Closure,
                sprintf('Route [%s] uses a Closure which breaks php artisan route:cache', $route->uri())
            );

            // Verify serializability of compiled route actions
            $route->prepareForSerialization();
        }
    }

    public function test_sensitive_data_masker_redacts_financial_secrets_pan_and_customer_pii(): void
    {
        $rawPayload = [
            'paymentId' => '550e8400-e29b-41d4-a716-446655440000',
            'amount' => '1500000.00',
            'vnp_SecureHash' => 'a9f8e7d6c5b4a3f2e1d0987654321fedcba',
            'signature' => 'hmac_sha256_secret_signature_value',
            'X-Provider-Signature' => 'provider_sig_12345',
            'accessKey' => 'F8BBA842ECF85',
            'secretKey' => 'K951B6PE1waDMi640xX08PD3vg6EkVlz',
            'cardNumber' => '9704198526191432198',
            'accountNumber' => '0123456789012',
            'cvv' => '123',
            'otp' => '654321',
            'customer' => [
                'fullName' => 'NGUYEN VAN AN',
                'email' => 'nguyenvanan@example.com',
                'phone' => '0901234567',
                'identityDocument' => '079099001234',
            ],
            'checkoutUrl' => 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html?vnp_Amount=150000000&vnp_SecureHash=abcdef1234567890',
        ];

        $masked = SensitiveDataMasker::maskArray($rawPayload);

        // Non-sensitive fields preserved
        $this->assertEquals('550e8400-e29b-41d4-a716-446655440000', $masked['paymentId']);
        $this->assertEquals('1500000.00', $masked['amount']);

        // Secrets & cryptographic hashes redacted
        $this->assertEquals('[REDACTED]', $masked['vnp_SecureHash']);
        $this->assertEquals('[REDACTED]', $masked['signature']);
        $this->assertEquals('[REDACTED]', $masked['X-Provider-Signature']);
        $this->assertEquals('[REDACTED]', $masked['accessKey']);
        $this->assertEquals('[REDACTED]', $masked['secretKey']);
        $this->assertEquals('[REDACTED]', $masked['cvv']);
        $this->assertEquals('[REDACTED]', $masked['otp']);

        // Card PAN & bank account masked (first 4 and last 4 visible)
        $this->assertEquals('9704***********2198', $masked['cardNumber']);
        $this->assertEquals('0123*****9012', $masked['accountNumber']);

        // Customer PII masked
        $this->assertEquals('N**** V** A*', $masked['customer']['fullName']);
        $this->assertEquals('ng***n@example.com', $masked['customer']['email']);
        $this->assertEquals('090****567', $masked['customer']['phone']);
        $this->assertEquals('********1234', $masked['customer']['identityDocument']);

        // URL query parameter vnp_SecureHash redacted while preserving base URL & vnp_Amount
        $this->assertStringContainsString('vnp_Amount=150000000', $masked['checkoutUrl']);
        $this->assertStringContainsString('vnp_SecureHash=[REDACTED]', $masked['checkoutUrl']);
        $this->assertStringNotContainsString('abcdef1234567890', $masked['checkoutUrl']);
    }

    public function test_monolog_sanitize_log_processor_redacts_secrets_and_pan_in_log_records(): void
    {
        $processor = new SanitizeLogProcessor();

        $record = new LogRecord(
            datetime: new \DateTimeImmutable(),
            channel: 'testing',
            level: Level::Error,
            message: 'Webhook failed for card 9704198526191432198 with Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.c2lnbmF0dXJlX2hlcmU and ?vnp_SecureHash=secret_hash_999',
            context: [
                'signature' => 'raw_hmac_signature_value',
                'cardNumber' => '4111222233334444',
                'email' => 'passenger@airline.vn',
                'phone' => '0987654321',
            ],
            extra: []
        );

        /** @var LogRecord $sanitized */
        $sanitized = $processor($record);

        $this->assertStringNotContainsString('9704198526191432198', $sanitized->message);
        $this->assertStringContainsString('9704***********2198', $sanitized->message);
        $this->assertStringContainsString('Bearer [REDACTED]', $sanitized->message);
        $this->assertStringContainsString('vnp_SecureHash=[REDACTED]', $sanitized->message);
        $this->assertStringNotContainsString('secret_hash_999', $sanitized->message);

        $this->assertEquals('[REDACTED]', $sanitized->context['signature']);
        $this->assertEquals('4111********4444', $sanitized->context['cardNumber']);
        $this->assertEquals('pa***r@airline.vn', $sanitized->context['email']);
        $this->assertEquals('098****321', $sanitized->context['phone']);
    }

    public function test_log_channels_register_sanitizer_through_laravel_tap_only(): void
    {
        foreach (['single', 'daily', 'slack', 'papertrail', 'stderr', 'syslog', 'errorlog'] as $channel) {
            $this->assertContains(
                SanitizeLogProcessor::class,
                config("logging.channels.{$channel}.tap", []),
                "{$channel} must attach the sanitizer through Laravel's tap API"
            );

            $this->assertNotContains(
                SanitizeLogProcessor::class,
                config("logging.channels.{$channel}.processors", []),
                "{$channel} must not ask Laravel to instantiate the tap as a Monolog ProcessorInterface"
            );
        }
    }

    public function test_rotated_logs_are_compressed_before_source_is_removed(): void
    {
        $directory = storage_path('framework/testing-log-archive-' . Str::uuid());
        $source = $directory . '/laravel-2020-01-01.log';
        File::ensureDirectoryExists($directory);
        File::put($source, "payment archive evidence\n");
        touch($source, now()->subDays(2)->getTimestamp());

        try {
            $this->assertSame(0, Artisan::call('payments:archive-logs', [
                '--path' => $directory,
                '--retention-days' => 90,
            ]));
            $this->assertFileDoesNotExist($source);
            $this->assertFileExists($source . '.gz');
            $this->assertSame("payment archive evidence\n", gzdecode((string) File::get($source . '.gz')));
        } finally {
            File::deleteDirectory($directory);
        }
    }

    public function test_webhook_transaction_audit_log_redacts_sensitive_gateway_and_customer_fields_in_database(): void
    {
        $secret = 'whsec_test_audit_mask_' . Str::random(12);
        config([
            'payment.stripe.webhook_secret' => $secret,
            'payment.stripe.currency' => 'vnd',
        ]);

        $bookingId = (string) Str::uuid();
        $payment = Payment::create([
            'booking_id' => $bookingId,
            'idempotency_key' => 'idem_audit_mask_' . Str::random(16),
            'amount' => '1500000.00',
            'method' => PaymentMethod::STRIPE,
            'status' => PaymentStatus::PROCESSING,
            'expires_at' => now()->addMinutes(10),
        ]);

        $txnRef = 'pi_mask_' . Str::random(8);
        $event = [
            'id' => 'evt_mask_' . Str::random(8),
            'type' => 'checkout.session.completed',
            'data' => [
                'object' => [
                    'id' => 'cs_test_mask',
                    'payment_intent' => $txnRef,
                    'payment_status' => 'paid',
                    'currency' => 'vnd',
                    'amount_total' => 1500000,
                    'metadata' => ['payment_id' => (string) $payment->id],
                ],
            ],
            'signature' => 'secret_hmac_sig',
            'cardNumber' => '9704198526191432198',
            'accountNumber' => '19034567890011',
            'email' => 'khachhang@vietjet.com',
            'phone' => '0912345678',
            'identityDocument' => '001095009988',
        ];
        $rawBody = json_encode($event, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
        $ts = time();
        $sig = hash_hmac('sha256', "{$ts}.{$rawBody}", $secret);

        $payload = array_merge($event, [
            '_rawBody' => $rawBody,
            '_stripeSignature' => "t={$ts},v1={$sig}",
        ]);

        /** @var PaymentService $paymentService */
        $paymentService = app(PaymentService::class);
        $result = $paymentService->processWebhook('stripe', $payload);

        $this->assertTrue($result['isSuccess']);

        /** @var PaymentTransaction|null $tx */
        $tx = PaymentTransaction::where('payment_id', $payment->id)
            ->where('provider_transaction_id', $txnRef)
            ->first();

        $this->assertNotNull($tx);
        $this->assertEquals('[REDACTED]', $tx->raw_response['signature']);
        $this->assertNotEquals($sig, $tx->raw_response['signature']);
        $this->assertEquals('9704***********2198', $tx->raw_response['cardNumber']);
        $this->assertEquals('1903******0011', $tx->raw_response['accountNumber']);
        $this->assertEquals('kh***g@vietjet.com', $tx->raw_response['email']);
        $this->assertEquals('091****678', $tx->raw_response['phone']);
        $this->assertEquals('********9988', $tx->raw_response['identityDocument']);
        $this->assertEquals($bookingId, $tx->booking_id);
    }

    public function test_worker_consumer_automatically_recovers_from_transient_rabbitmq_disconnect(): void
    {
        $bookingId = (string) Str::uuid();
        $sagaId = (string) Str::uuid();
        $correlationId = (string) Str::uuid();
        $commandId = (string) Str::uuid();

        $realFake = new FakeRabbitMQService();
        $realFake->pushToQueue('payment.commands.queue', [
            'commandId' => $commandId,
            'eventType' => 'InitiatePaymentCommand',
            'eventVersion' => 1,
            'occurredAt' => now()->toIso8601ZuluString(),
            'producer' => 'booking-service',
            'sagaId' => $sagaId,
            'correlationId' => $correlationId,
            'payload' => [
                'bookingId' => $bookingId,
                'amountSnapshot' => '1450000.00',
                'method' => 'STRIPE',
                'idempotencyKey' => 'idem_worker_recover_' . Str::random(16),
                'expiresAt' => now()->addMinutes(15)->toIso8601ZuluString(),
            ],
        ]);

        $attempts = 0;
        $flakyBroker = \Mockery::mock(RabbitMQServiceInterface::class);
        $flakyBroker->shouldReceive('consume')
            ->twice()
            ->andReturnUsing(function (string $queue, callable $callback, array $options = []) use (&$attempts, $realFake) {
                $attempts++;
                if ($attempts === 1) {
                    throw new \RuntimeException('AMQP socket connection reset by peer (password=super_secret_broker_pwd)');
                }
                return $realFake->consume($queue, $callback, $options);
            });

        $this->app->instance(RabbitMQServiceInterface::class, $flakyBroker);

        $exitCode = Artisan::call('payments:consume-commands', [
            '--once' => true,
            '--max-retries' => 3,
            '--retry-sleep' => 0,
        ]);

        $this->assertEquals(0, $exitCode);
        $this->assertEquals(2, $attempts);
        $this->assertDatabaseHas('payments', [
            'booking_id' => $bookingId,
            'status' => PaymentStatus::PROCESSING->value,
        ]);
    }

    public function test_edge_case_duplicate_webhook_storm_and_aero_clients_jwt_audience(): void
    {
        $secret = 'whsec_test_storm_' . Str::random(12);
        config([
            'payment.stripe.webhook_secret' => $secret,
            'payment.stripe.currency' => 'vnd',
        ]);

        $bookingId = (string) Str::uuid();
        $payment = Payment::create([
            'booking_id' => $bookingId,
            'idempotency_key' => 'idem_storm_' . Str::random(16),
            'amount' => '1800000.00',
            'method' => PaymentMethod::STRIPE,
            'status' => PaymentStatus::PROCESSING,
            'expires_at' => now()->addMinutes(10),
        ]);

        $txnRef = 'pi_storm_' . Str::random(8);
        $rawBody = json_encode([
            'id' => 'evt_storm_' . Str::random(8),
            'type' => 'checkout.session.completed',
            'data' => [
                'object' => [
                    'id' => 'cs_test_storm',
                    'payment_intent' => $txnRef,
                    'payment_status' => 'paid',
                    'currency' => 'vnd',
                    'amount_total' => 1800000,
                    'metadata' => ['payment_id' => (string) $payment->id],
                ],
            ],
        ], JSON_UNESCAPED_SLASHES);
        $ts = time();
        $sig = hash_hmac('sha256', "{$ts}.{$rawBody}", $secret);

        // Fire 5 consecutive identical webhooks (simulating gateway retry storm)
        for ($i = 0; $i < 5; $i++) {
            $res = $this->call(
                'POST',
                '/api/v1/payments/stripe-webhook',
                [],
                [],
                [],
                [
                    'CONTENT_TYPE' => 'application/json',
                    'HTTP_STRIPE_SIGNATURE' => "t={$ts},v1={$sig}",
                ],
                $rawBody
            );
            $res->assertStatus(200);
        }

        // Only 1 PaymentCompleted event recorded in outbox
        $this->assertEquals(
            1,
            OutboxEvent::where('aggregate_id', $payment->id)->where('event_type', 'PaymentCompleted')->count()
        );

        // Verify JWT token with docker-compose audience 'aero-clients' is accepted
        $jwtSecret = (string) (env('JWT_SECRET') ?: 'sprint7_integration_jwt_secret_key');
        putenv("JWT_SECRET={$jwtSecret}");
        $_ENV['JWT_SECRET'] = $jwtSecret;
        $_SERVER['JWT_SECRET'] = $jwtSecret;

        $header = rtrim(strtr(base64_encode((string) json_encode(['alg' => 'HS256', 'typ' => 'JWT'])), '+/', '-_'), '=');
        $claims = rtrim(strtr(base64_encode((string) json_encode([
            'sub' => '11111111-1111-1111-1111-111111111111',
            'userId' => '11111111-1111-1111-1111-111111111111',
            'roles' => ['ADMIN'],
            'iss' => 'aero-identity-service',
            'aud' => 'aero-clients',
            'exp' => time() + 3600,
        ])), '+/', '-_'), '=');
        $sig = rtrim(strtr(base64_encode(hash_hmac('sha256', "{$header}.{$claims}", $jwtSecret, true)), '+/', '-_'), '=');
        $token = "{$header}.{$claims}.{$sig}";

        Http::fake(['*/api/v1/auth/verify' => Http::response([
            'success' => true,
            'data' => [
                'userId' => '11111111-1111-1111-1111-111111111111',
                'roles' => ['ADMIN'],
            ],
        ], 200)]);

        $statusResponse = $this->withHeaders([
            'Authorization' => "Bearer {$token}",
        ])->getJson("/api/v1/payments/{$payment->id}");

        $statusResponse->assertStatus(200);
        $statusResponse->assertJsonPath('data.status', 'COMPLETED');
    }
}
