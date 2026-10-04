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
            'method' => ['required_without:paymentMethod', 'nullable', 'string', 'in:BANK_TRANSFER,VNPAY,MOMO,bank_transfer,vnpay,momo'],
            'paymentMethod' => ['nullable', 'string', 'in:BANK_TRANSFER,VNPAY,MOMO,bank_transfer,vnpay,momo'],
            'amount' => ['sometimes', 'numeric', 'min:0'],
        ];
    }

    public function messages(): array
    {
        return [
            'bookingId.required' => 'The booking id field is required.',
            'bookingId.uuid' => 'The booking id must be a valid UUID.',
            'method.required_without' => 'The payment method field is required.',
            'method.in' => 'The payment method must be one of: BANK_TRANSFER, VNPAY, MOMO.',
            'paymentMethod.in' => 'The payment method must be one of: BANK_TRANSFER, VNPAY, MOMO.',
        ];
    }
}
