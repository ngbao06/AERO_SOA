<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;
use Illuminate\Support\Str;

class RequireAdminRole
{
    public function handle(Request $request, Closure $next): Response
    {
        // 1. Internal Saga call check (MUST be authenticated by internal secret)
        $internalService = $request->header('X-Internal-Service');
        $internalSecret = $request->header('X-Internal-Secret');
        $expectedSecret = (string) (config('services.booking.internal_secret') ?? env('INTERNAL_SERVICE_SECRET'));

        if (!empty($expectedSecret) && $internalService && $internalSecret && hash_equals($expectedSecret, $internalSecret)) {
            if (in_array($internalService, ['booking-service', 'saga-orchestrator', 'payment-service'], true)) {
                return $next($request);
            }
        }

        // 2. Verified JWT roles check
        $roles = (array) $request->attributes->get('roles', []);

        if (!in_array('ADMIN', $roles, true)) {
            return response()->json([
                'success' => false,
                'message' => 'Admin role required to perform this action',
                'data' => null,
                'error' => [
                    'code' => 'ROLE_REQUIRED',
                    'details' => [
                        ['field' => 'role', 'issue' => 'Requires ADMIN role or authenticated Saga internal call'],
                    ],
                ],
                'timestamp' => now()->toIso8601ZuluString(),
                'requestId' => $request->header('X-Request-Id', (string) Str::uuid()),
            ], 403);
        }

        return $next($request);
    }
}
