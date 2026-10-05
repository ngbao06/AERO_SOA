<?php

use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;

$app = Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        //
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

            return response()->json([
                'success' => false,
                'message' => 'Validation error',
                'data' => null,
                'error' => [
                    'code' => 'VALIDATION_ERROR',
                    'details' => $details,
                ],
                'timestamp' => now()->toIso8601ZuluString(),
                'requestId' => $request->header('X-Request-Id', (string) \Illuminate\Support\Str::uuid()),
            ], 400);
        });

        $exceptions->render(function (\Symfony\Component\HttpKernel\Exception\NotFoundHttpException $e, \Illuminate\Http\Request $request) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage() ?: 'Resource not found',
                'data' => null,
                'error' => [
                    'code' => 'RESOURCE_NOT_FOUND',
                    'details' => [],
                ],
                'timestamp' => now()->toIso8601ZuluString(),
                'requestId' => $request->header('X-Request-Id', (string) \Illuminate\Support\Str::uuid()),
            ], 404);
        });

        $exceptions->render(function (\Illuminate\Auth\AuthenticationException $e, \Illuminate\Http\Request $request) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthenticated',
                'data' => null,
                'error' => [
                    'code' => 'AUTHENTICATION_REQUIRED',
                    'details' => [],
                ],
                'timestamp' => now()->toIso8601ZuluString(),
                'requestId' => $request->header('X-Request-Id', (string) \Illuminate\Support\Str::uuid()),
            ], 401);
        });
    })->create();

$envPath = file_exists(dirname(__DIR__) . '/.env')
    ? dirname(__DIR__)
    : (file_exists(dirname(__DIR__, 3) . '/.env') ? dirname(__DIR__, 3) : dirname(__DIR__));

$app->useEnvironmentPath($envPath);

return $app;
