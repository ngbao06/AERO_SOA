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
        // Internal Saga call
        if ($request->header('X-Internal-Service') === 'booking-service' || $request->header('X-Internal-Service') === 'saga-orchestrator') {
            return $next($request);
        }

        $roles = (array) $request->attributes->get('roles', []);

        if (!in_array('ADMIN', $roles, true)) {
            return response()->json([
                'success' => false,
                'message' => 'Admin role required to perform this action',
                'data' => null,
                'error' => [
                    'code' => 'ROLE_REQUIRED',
                    'details' => [
                        ['field' => 'role', 'issue' => 'Requires ADMIN role or Saga internal call'],
                    ],
                ],
                'timestamp' => now()->toIso8601ZuluString(),
                'requestId' => $request->header('X-Request-Id', (string) Str::uuid()),
            ], 403);
        }

        return $next($request);
    }
}
