<?php

namespace App\Http\Responses;

use Illuminate\Http\JsonResponse;
use Illuminate\Support\Str;
use Carbon\Carbon;

trait ApiResponse
{
    /**
     * Build success response with X-Request-Id header
     */
    protected function successResponse($data, string $message = '', int $code = 200): JsonResponse
    {
        $requestId = request()->header('X-Request-Id') ?: Str::uuid()->toString();

        return response()->json([
            'success' => true,
            'message' => $message,
            'data' => $data,
            'error' => null,
            'timestamp' => Carbon::now()->toIso8601ZuluString(),
            'requestId' => $requestId,
        ], $code)->header('X-Request-Id', $requestId);
    }

    /**
     * Build error response with X-Request-Id header
     */
    protected function errorResponse(string $message, string $errorCode, array $details = [], int $code = 400): JsonResponse
    {
        $requestId = request()->header('X-Request-Id') ?: Str::uuid()->toString();

        return response()->json([
            'success' => false,
            'message' => $message,
            'data' => null,
            'error' => [
                'code' => $errorCode,
                'details' => $details,
            ],
            'timestamp' => Carbon::now()->toIso8601ZuluString(),
            'requestId' => $requestId,
        ], $code)->header('X-Request-Id', $requestId);
    }
}
