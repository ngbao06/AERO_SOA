<?php

namespace App\Exceptions;

use Exception;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class ApiException extends Exception
{
    protected string $errorCode;
    protected int $statusCode;
    protected array $details;

    public function __construct(string $message, string $errorCode = 'INTERNAL_ERROR', int $statusCode = 500, array $details = [])
    {
        parent::__construct($message);
        $this->errorCode = $errorCode;
        $this->statusCode = $statusCode;
        $this->details = $details;
    }

    public function getErrorCode(): string
    {
        return $this->errorCode;
    }

    public function getStatusCode(): int
    {
        return $this->statusCode;
    }

    public function getDetails(): array
    {
        return $this->details;
    }

    public function render(Request $request): JsonResponse
    {
        $requestId = $request->header('X-Request-Id', (string) Str::uuid());

        return response()->json([
            'success' => false,
            'message' => $this->getMessage(),
            'data' => null,
            'error' => [
                'code' => $this->errorCode,
                'details' => $this->details,
            ],
            'timestamp' => now()->toIso8601ZuluString(),
            'requestId' => $requestId,
        ], $this->statusCode)->header('X-Request-Id', $requestId);
    }
}
