<?php

namespace App\Http\Requests\Budget;

use Illuminate\Foundation\Http\FormRequest;

class DeferEarmarkRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->hasRole('Budget Office') ?? false;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'rejection_reason' => ['required', 'string', 'min:10', 'max:2000'],
            'remarks' => ['nullable', 'string', 'max:2000'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'rejection_reason.required' => 'Give a reason for deferring this request.',
            'rejection_reason.min' => 'The reason for deferral must be at least 10 characters.',
        ];
    }
}
