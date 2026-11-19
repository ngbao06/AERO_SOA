<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\Response;

class VerifyInternalService
{
    public function handle(Request $request, Closure $next): Response
    {
        $internalService = trim((string) $request->header('X-Internal-Service', ''));
        $providedSecret = trim((string) $request->header('X-Internal-Secret', ''));
        $expectedSecret = trim((string) (config('services.booking.internal_secret') ?: (getenv('INTERNAL_SERVICE_SECRET') ?: '')));

        if ($expectedSecret === '') {
            return $this->errorResponse($request, 503, 'SERVICE_UNAVAILABLE', 'Internal service authentication is not configured');
        }

        if ($internalService === '' || $providedSecret === '') {
            return $this->errorResponse($request, 401, 'AUTHENTICATION_REQUIRED', 'Missing internal service credentials');
        }

        if (!hash_equals($expectedSecret, $providedSecret)) {
            return $this->errorResponse($request, 403, 'FORBIDDEN', 'Invalid internal service credentials');
        }

        $request->attributes->set('isInternal', true);
        $request->attributes->set('internalService', $internalService);

        return $next($request);
    }

    protected function errorResponse(Request $request, int $status, string $code, string $message): Response
    {
        return response()->json([
            'success' => false,
            'message' => $message,
            'data' => null,
            'error' => [
                'code' => $code,
                'details' => [],
            ],
            'timestamp' => now()->toIso8601ZuluString(),
            'requestId' => $request->header('X-Request-Id', (string) Str::uuid()),
        ], $status);
    }
}
