<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;
use Illuminate\Support\Str;

class EnsureIdempotency
{
    /**
     * Handle an incoming request.
     */
    public function handle(Request $request, Closure $next): Response
    {
        $idempotencyKey = $request->header('Idempotency-Key');

        if (!$idempotencyKey) {
            return response()->json([
                'success' => false,
                'message' => 'Missing Idempotency-Key header',
                'data' => null,
                'error' => [
                    'code' => 'VALIDATION_ERROR',
                    'details' => [
                        [
                            'field' => 'Idempotency-Key',
                            'issue' => 'Header Idempotency-Key is required for payment operations',
                        ],
                    ],
                ],
                'timestamp' => now()->toIso8601ZuluString(),
                'requestId' => $request->header('X-Request-Id', (string) Str::uuid()),
            ], 400);
        }

        $keyLength = strlen($idempotencyKey);
        if ($keyLength < 16 || $keyLength > 100) {
            return response()->json([
                'success' => false,
                'message' => 'Invalid Idempotency-Key length',
                'data' => null,
                'error' => [
                    'code' => 'VALIDATION_ERROR',
                    'details' => [
                        [
                            'field' => 'Idempotency-Key',
                            'issue' => 'Idempotency-Key must be between 16 and 100 characters long',
                        ],
                    ],
                ],
                'timestamp' => now()->toIso8601ZuluString(),
                'requestId' => $request->header('X-Request-Id', (string) Str::uuid()),
            ], 400);
        }

        $request->attributes->set('idempotency_key', $idempotencyKey);

        return $next($request);
    }
}
