<?php

use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use App\Http\Middleware\CollectPrometheusMetrics;
use App\Http\Middleware\EnsureRequestIdHeader;
use App\Console\Commands\ConsumePaymentCommandsCommand;
use App\Console\Commands\ArchivePaymentLogsCommand;
use App\Console\Commands\ExpirePaymentsCommand;
use App\Console\Commands\PublishOutboxCommand;
use App\Console\Commands\ReconcilePaymentsCommand;

$app = Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
    )
    ->withCommands([
        __DIR__.'/../app/Console/Commands',
        ArchivePaymentLogsCommand::class,
        ConsumePaymentCommandsCommand::class,
        ExpirePaymentsCommand::class,
        PublishOutboxCommand::class,
        ReconcilePaymentsCommand::class,
    ])
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->append(EnsureRequestIdHeader::class);
        $middleware->append(CollectPrometheusMetrics::class);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->render(function (\Illuminate\Validation\ValidationException $e, \Illuminate\Http\Request $request) {
            $details = [];
            foreach ($e->errors() as $field => $messages) {
                foreach ($messages as $msg) {
                    $details[] = [
                        'field' => $field,
                        'issue' => $msg,
                    ];
                }
            }

            $requestId = $request->header('X-Request-Id') ?: (string) \Illuminate\Support\Str::uuid();

            return response()->json([
                'success' => false,
                'message' => 'Validation error',
                'data' => null,
                'error' => [
                    'code' => 'VALIDATION_ERROR',
                    'details' => $details,
                ],
                'timestamp' => now()->toIso8601ZuluString(),
                'requestId' => $requestId,
            ], 400)->header('X-Request-Id', $requestId);
        });

        $exceptions->render(function (\Symfony\Component\HttpKernel\Exception\NotFoundHttpException $e, \Illuminate\Http\Request $request) {
            $requestId = $request->header('X-Request-Id') ?: (string) \Illuminate\Support\Str::uuid();

            return response()->json([
                'success' => false,
                'message' => $e->getMessage() ?: 'Resource not found',
                'data' => null,
                'error' => [
                    'code' => 'RESOURCE_NOT_FOUND',
                    'details' => [],
                ],
                'timestamp' => now()->toIso8601ZuluString(),
                'requestId' => $requestId,
            ], 404)->header('X-Request-Id', $requestId);
        });

        $exceptions->render(function (\Symfony\Component\HttpKernel\Exception\MethodNotAllowedHttpException $e, \Illuminate\Http\Request $request) {
            $requestId = $request->header('X-Request-Id') ?: (string) \Illuminate\Support\Str::uuid();

            return response()->json([
                'success' => false,
                'message' => $e->getMessage() ?: 'HTTP method not allowed for this endpoint',
                'data' => null,
                'error' => [
                    'code' => 'METHOD_NOT_ALLOWED',
                    'details' => [],
                ],
                'timestamp' => now()->toIso8601ZuluString(),
                'requestId' => $requestId,
            ], 405)->header('X-Request-Id', $requestId);
        });

        $exceptions->render(function (\Illuminate\Auth\AuthenticationException $e, \Illuminate\Http\Request $request) {
            $requestId = $request->header('X-Request-Id') ?: (string) \Illuminate\Support\Str::uuid();

            return response()->json([
                'success' => false,
                'message' => 'Unauthenticated',
                'data' => null,
                'error' => [
                    'code' => 'AUTHENTICATION_REQUIRED',
                    'details' => [],
                ],
                'timestamp' => now()->toIso8601ZuluString(),
                'requestId' => $requestId,
            ], 401)->header('X-Request-Id', $requestId);
        });
    })->create();

$envPath = file_exists(dirname(__DIR__) . '/.env')
    ? dirname(__DIR__)
    : (file_exists(dirname(__DIR__, 3) . '/.env') ? dirname(__DIR__, 3) : dirname(__DIR__));

$app->useEnvironmentPath($envPath);

return $app;
