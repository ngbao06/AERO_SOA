<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\Response;

class EnsureRequestIdHeader
{
    /**
     * Ensure every incoming and outgoing response contains a standard X-Request-Id
     */
    public function handle(Request $request, Closure $next): Response
    {
        $requestId = $request->header('X-Request-Id');
        if (empty($requestId) || !Str::isUuid($requestId)) {
            $requestId = (string) Str::uuid();
            $request->headers->set('X-Request-Id', $requestId);
        }

        $response = $next($request);

        if (!$response->headers->has('X-Request-Id')) {
            $response->headers->set('X-Request-Id', $requestId);
        }

        return $response;
    }
}
