<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\Response;

class VerifyJwtToken
{
    public function handle(Request $request, Closure $next): Response
    {
        $service = (string) $request->header('X-Internal-Service', '');
        $secret = (string) $request->header('X-Internal-Secret', '');
        $expected = (string) config('services.booking.internal_secret', '');
        if ($service !== '' && $expected !== '' && hash_equals($expected, $secret)) {
            $request->attributes->set('userId', $request->header('X-User-Id', (string) Str::uuid()));
            $roles = array_filter(array_map('trim', explode(',', (string) $request->header('X-User-Roles', 'SYSTEM,SERVICE'))));
            $request->attributes->set('roles', $roles);
            $request->attributes->set('isInternal', true);
            return $next($request);
        }

        $authorization = (string) $request->header('Authorization', '');
        if (!str_starts_with($authorization, 'Bearer ') || trim(substr($authorization, 7)) === '') {
            return $this->error($request, 401, 'AUTHENTICATION_REQUIRED', 'Missing or invalid Bearer token');
        }

        try {
            $response = Http::acceptJson()->timeout(3)->withHeaders([
                'Authorization' => $authorization,
                'X-Request-Id' => $request->header('X-Request-Id', (string) Str::uuid()),
            ])->get((string) config('services.identity.verify_url'));
        } catch (\Throwable) {
            return $this->error($request, 503, 'IDENTITY_SERVICE_UNAVAILABLE', 'Authentication service unavailable');
        }
        if (in_array($response->status(), [401, 403], true)) {
            $status = $response->status();
            $defaultCode = $status === 403 ? 'FORBIDDEN' : 'TOKEN_INVALID';
            return $this->error(
                $request,
                $status,
                (string) ($response->json('error.code') ?: $defaultCode),
                (string) ($response->json('message') ?: 'Identity service rejected the token')
            );
        }
        if (!$response->successful()) {
            return $this->error($request, 503, 'IDENTITY_SERVICE_UNAVAILABLE', 'Authentication service unavailable');
        }

        $identity = $response->json('data');
        $userId = $identity['userId'] ?? null;
        $roles = $identity['roles'] ?? ($identity['role'] ?? null);
        $roles = is_array($roles) ? $roles : array_filter([(string) $roles]);
        if (!$userId || $roles === []) {
            return $this->error($request, 401, 'TOKEN_INVALID', 'Identity response is incomplete');
        }
        $request->attributes->set('userId', $userId);
        $request->attributes->set('roles', $roles);
        $request->attributes->set('jti', $identity['jti'] ?? null);
        return $next($request);
    }

    private function error(Request $request, int $status, string $code, string $message): Response
    {
        return response()->json([
            'success' => false, 'message' => $message, 'data' => null,
            'error' => ['code' => $code, 'details' => []],
            'timestamp' => now()->toIso8601ZuluString(),
            'requestId' => $request->header('X-Request-Id', (string) Str::uuid()),
        ], $status);
    }
}
