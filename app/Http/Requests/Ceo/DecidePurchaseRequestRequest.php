<?php

namespace App\Http\Requests\Ceo;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

/**
 * The CEO's approve-or-defer decision on a purchase request. Deferring always records why.
 */
class DecidePurchaseRequestRequest extends FormRequest
{
    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'decision' => ['required', 'string', 'in:approve,reject'],
            'rejection_reason' => ['nullable', 'required_if:decision,reject', 'string', 'min:10', 'max:2000'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'rejection_reason.required_if' => 'Give a reason for deferring this request.',
            'rejection_reason.min' => 'The reason for deferral must be at least 10 characters.',
        ];
    }

    public function isApproval(): bool
    {
        return $this->validated('decision') === 'approve';
    }
}
