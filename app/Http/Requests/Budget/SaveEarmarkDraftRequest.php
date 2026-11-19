<?php

namespace App\Http\Requests\Budget;

use App\Concerns\ValidatesEarmarkFields;
use Illuminate\Foundation\Http\FormRequest;

/**
 * Unsaved or draft earmark values: every field is optional, but types and lengths still apply.
 * Used by "Save draft", the live preview and the draft export.
 */
class SaveEarmarkDraftRequest extends FormRequest
{
    use ValidatesEarmarkFields;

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
            'approved_budget_total' => ['nullable', 'numeric', 'min:0', 'decimal:0,2'],
            'fund_cluster_code' => $this->fundClusterRule(required: false),
            'fund_details' => ['nullable', 'string', 'max:255'],
            'procurement_type' => $this->procurementTypeRule(required: false),
            'pr_title' => ['nullable', 'string', 'max:255'],
            'legal_basis' => ['nullable', 'string', 'max:255'],
            'earmark_programs_activities' => ['nullable', 'string', 'max:1000'],
            'earmark_responsibility_center' => ['nullable', 'string', 'max:255'],
            'earmark_date_to' => ['nullable', 'date'],
            ...$this->objectOfExpenditureRules(),
            'remarks' => ['nullable', 'string', 'max:2000'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return $this->earmarkFieldMessages();
    }
}
