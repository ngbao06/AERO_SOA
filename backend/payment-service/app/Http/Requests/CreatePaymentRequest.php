<?php

namespace App\Http\Requests;

use App\Enums\PaymentMethod;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class CreatePaymentRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'bookingId' => ['required', 'uuid'],
            'method' => ['required', Rule::enum(PaymentMethod::class)],
        ];
    }

    public function messages(): array
    {
        return [
            'bookingId.required' => 'The booking id field is required.',
            'bookingId.uuid' => 'The booking id must be a valid UUID.',
            'method.required' => 'The payment method field is required.',
        ];
    }
}
