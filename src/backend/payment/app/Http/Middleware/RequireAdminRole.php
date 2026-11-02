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
        // 1. Internal Saga call check (already verified by VerifyJwtToken or internal secret header)
        if ($request->attributes->get('isInternal') === true) {
            return $next($request);
        }

        $internalSecret = $request->header('X-Internal-Secret');
        $expectedSecret = (string) (config('services.booking.internal_secret') ?? env('INTERNAL_SERVICE_SECRET'));

        if (!empty($expectedSecret) && !empty($internalSecret) && hash_equals($expectedSecret, (string) $internalSecret)) {
            $request->attributes->set('isInternal', true);
            return $next($request);
        }

        // 2. Verified JWT roles check
        $roles = (array) $request->attributes->get('roles', []);
        $allowedRoles = ['ADMIN', 'SYSTEM', 'SERVICE', 'SAGA'];

        if (empty(array_intersect($allowedRoles, $roles))) {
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
