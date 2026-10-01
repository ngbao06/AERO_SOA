<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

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
            'method' => ['required_without:paymentMethod', 'nullable', 'string'],
            'paymentMethod' => ['nullable', 'string'],
            'amount' => ['sometimes', 'numeric', 'min:0'],
        ];
    }

    public function messages(): array
    {
        return [
            'bookingId.required' => 'The booking id field is required.',
            'bookingId.uuid' => 'The booking id must be a valid UUID.',
            'method.required_without' => 'The payment method field (method or paymentMethod) is required.',
        ];
    }
}
