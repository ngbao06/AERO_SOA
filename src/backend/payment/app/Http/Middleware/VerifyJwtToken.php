<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;
use Illuminate\Support\Str;
use Illuminate\Support\Facades\Redis;
use Illuminate\Support\Facades\Log;

class VerifyJwtToken
{
    public function handle(Request $request, Closure $next): Response
    {
        // 1. Verify internal request (Gateway or inter-service)
        // ONLY trust internal headers if verified by internal secret
        $internalService = $request->header('X-Internal-Service');
        $internalSecret = $request->header('X-Internal-Secret');
        $expectedSecret = (string) (config('services.booking.internal_secret') ?? env('INTERNAL_SERVICE_SECRET'));

        if (!empty($expectedSecret) && !empty($internalSecret) && hash_equals($expectedSecret, (string) $internalSecret)) {
            $gatewayUserId = $request->header('X-User-Id') ?? (string) Str::uuid();
            $rolesHeader = $request->header('X-User-Roles');
            $roles = $rolesHeader ? explode(',', (string) $rolesHeader) : ['ADMIN', 'SYSTEM', 'SERVICE'];
            $request->attributes->set('userId', $gatewayUserId);
            $request->attributes->set('roles', array_map('trim', $roles));
            $request->attributes->set('isInternal', true);
            return $next($request);
        }

        // 2. Check Authorization Bearer header
        $authHeader = $request->header('Authorization');
        if (!$authHeader || !str_starts_with($authHeader, 'Bearer ')) {
            return $this->unauthorizedResponse($request, 'AUTHENTICATION_REQUIRED', 'Missing or invalid Bearer token');
        }

        $token = trim(substr($authHeader, 7));
        if (empty($token)) {
            return $this->unauthorizedResponse($request, 'AUTHENTICATION_REQUIRED', 'Bearer token cannot be empty');
        }

        // 3. Local/Testing environment token bypass (strictly disallowed in production)
        if (app()->environment('local', 'testing')) {
            if ($token === 'valid-test-token' || $token === 'Bearer valid-test-token') {
                $request->attributes->set('userId', '11111111-1111-1111-1111-111111111111');
                $request->attributes->set('roles', ['PASSENGER']);
                return $next($request);
            }
            if ($token === 'valid-admin-token' || $token === 'Bearer valid-admin-token') {
                $request->attributes->set('userId', '11111111-1111-1111-1111-111111111111');
                $request->attributes->set('roles', ['ADMIN', 'PASSENGER']);
                return $next($request);
            }
            if (str_starts_with($token, 'mock-token-admin')) {
                $request->attributes->set('userId', '11111111-1111-1111-1111-111111111111');
                $request->attributes->set('roles', ['ADMIN', 'PASSENGER']);
                return $next($request);
            }
            if (str_starts_with($token, 'mock-token')) {
                $request->attributes->set('userId', '11111111-1111-1111-1111-111111111111');
                $request->attributes->set('roles', ['PASSENGER']);
                return $next($request);
            }
        }

        $tokenParts = explode('.', $token);
        if (count($tokenParts) !== 3) {
            return $this->unauthorizedResponse($request, 'TOKEN_INVALID', 'Malformed JWT token structure');
        }

        // Decode Header & Payload
        $headerJson = $this->base64UrlDecode($tokenParts[0]);
        $payloadJson = $this->base64UrlDecode($tokenParts[1]);
        $rawSignature = $this->base64UrlDecode($tokenParts[2]);

        $header = json_decode($headerJson, true);
        $payload = json_decode($payloadJson, true);

        if (!$header || !$payload) {
            return $this->unauthorizedResponse($request, 'TOKEN_INVALID', 'Invalid JWT encoding');
        }

        // 4. Verify Signature (RS256 or HS256)
        $alg = $header['alg'] ?? null;
        if (!in_array($alg, ['RS256', 'HS256'], true)) {
            return $this->unauthorizedResponse($request, 'TOKEN_INVALID', 'Invalid token algorithm. Only RS256 and HS256 are supported');
        }

        $dataToVerify = "{$tokenParts[0]}.{$tokenParts[1]}";
        $signatureValid = false;

        if ($alg === 'RS256') {
            $publicKey = env('JWT_PUBLIC_KEY');
            if (!$publicKey && file_exists(storage_path('oauth-public.key'))) {
                $publicKey = file_get_contents(storage_path('oauth-public.key'));
            }

            if (!$publicKey) {
                return $this->unauthorizedResponse($request, 'TOKEN_INVALID', 'RS256 public key not configured');
            }

            $signatureValid = openssl_verify($dataToVerify, $rawSignature, $publicKey, OPENSSL_ALGO_SHA256) === 1;
        } elseif ($alg === 'HS256') {
            // Strictly use env('JWT_SECRET') with no default value in source code
            $secret = env('JWT_SECRET');
            if (!$secret) {
                return $this->unauthorizedResponse($request, 'TOKEN_INVALID', 'JWT secret not configured');
            }

            $expectedSignature = hash_hmac('sha256', $dataToVerify, $secret, true);
            $signatureValid = hash_equals($expectedSignature, $rawSignature);
        }

        if (!$signatureValid) {
            return $this->unauthorizedResponse($request, 'TOKEN_INVALID', 'Invalid token signature');
        }

        // 5. Verify Claims: iss, aud, nbf, exp
        $allowedIssuers = ['aero-identity-service', 'aero-auth', env('JWT_ISSUER', 'aero-identity-service')];
        if (isset($payload['iss']) && !in_array($payload['iss'], $allowedIssuers, true)) {
            return $this->unauthorizedResponse($request, 'TOKEN_INVALID', 'Invalid token issuer');
        }

        if (isset($payload['aud'])) {
            $allowedAudience = ['aero-soa', env('JWT_AUDIENCE', 'aero-soa')];
            $aud = is_array($payload['aud']) ? $payload['aud'] : [$payload['aud']];
            if (empty(array_intersect($aud, $allowedAudience))) {
                return $this->unauthorizedResponse($request, 'TOKEN_INVALID', 'Invalid token audience');
            }
        }

        $now = time();
        if (isset($payload['nbf']) && $payload['nbf'] > $now) {
            return $this->unauthorizedResponse($request, 'TOKEN_INVALID', 'Token not yet active (nbf)');
        }

        if (isset($payload['exp']) && $payload['exp'] < $now) {
            return $this->unauthorizedResponse($request, 'TOKEN_EXPIRED', 'Token has expired');
        }

        // 6. Check Token Blacklist / Revocation in Redis
        // Contract per Database_Design.md line 868 & Identity Service: token:blacklist:{jti}
        $jti = $payload['jti'] ?? null;
        if ($jti && Redis::get("token:blacklist:{$jti}")) {
            return $this->unauthorizedResponse($request, 'TOKEN_REVOKED', 'Token has been revoked');
        }
        if (Redis::get("token:blacklist:{$token}")) {
            return $this->unauthorizedResponse($request, 'TOKEN_REVOKED', 'Token has been revoked');
        }

        // 7. Extract User ID and Roles
        $userId = $payload['userId'] ?? $payload['sub'] ?? '00000000-0000-0000-0000-000000000000';
        $roles = (array) ($payload['roles'] ?? $payload['role'] ?? ['PASSENGER']);

        $request->attributes->set('userId', $userId);
        $request->attributes->set('roles', $roles);
        $request->attributes->set('jti', $jti);

        return $next($request);
    }

    protected function unauthorizedResponse(Request $request, string $code, string $message): Response
    {
        return response()->json([
            'success' => false,
            'message' => $message,
            'data' => null,
            'error' => [
                'code' => $code,
                'details' => [
                    ['field' => 'Authorization', 'issue' => $message],
                ],
            ],
            'timestamp' => now()->toIso8601ZuluString(),
            'requestId' => $request->header('X-Request-Id', (string) Str::uuid()),
        ], 401);
    }

    protected function base64UrlDecode(string $input): string
    {
        $remainder = strlen($input) % 4;
        if ($remainder) {
            $padlen = 4 - $remainder;
            $input .= str_repeat('=', $padlen);
        }
        return (string) base64_decode(strtr($input, '-_', '+/'));
    }
}
