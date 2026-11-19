<?php

namespace App\Http\Requests\Budget;

use App\Concerns\ValidatesEarmarkFields;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class ApproveEarmarkRequest extends FormRequest
{
    use ValidatesEarmarkFields;

    public function authorize(): bool
    {
        return $this->user()?->hasRole('Budget Office') ?? false;
    }

    /**
     * The earmark date is the approval date, so the end date may not be in the past.
     *
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'approved_budget_total' => ['required', 'numeric', 'gt:0', 'decimal:0,2'],
            'fund_cluster_code' => $this->fundClusterRule(required: true),
            'fund_details' => ['nullable', 'string', 'max:255'],
            'procurement_type' => $this->procurementTypeRule(required: true),
            'pr_title' => ['nullable', 'string', 'max:255'],
            'legal_basis' => ['required', 'string', 'max:255'],
            'earmark_programs_activities' => ['required', 'string', 'max:1000'],
            'earmark_responsibility_center' => ['required', 'string', 'max:255'],
            'earmark_date_to' => ['required', 'date', 'after_or_equal:today'],
            ...$this->objectOfExpenditureRules(),
            'remarks' => ['required', 'string', 'max:2000'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            ...$this->earmarkFieldMessages(),
            'remarks.required' => 'Remarks are required to forward to CEO for approval.',
        ];
    }

    /**
     * @return array<int, callable(Validator): void>
     */
    public function after(): array
    {
        return [
            fn (Validator $validator) => $this->ensureApprovedTotalMatchesLines($validator),
        ];
    }
}
