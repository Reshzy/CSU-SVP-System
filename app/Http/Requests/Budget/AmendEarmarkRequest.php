<?php

namespace App\Http\Requests\Budget;

use App\Concerns\ValidatesEarmarkFields;
use App\Models\PurchaseRequest;
use App\Policies\EarmarkPolicy;
use App\Support\Earmark\ObjectOfExpenditureNormalizer;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class AmendEarmarkRequest extends FormRequest
{
    use ValidatesEarmarkFields;

    /**
     * 404 without an earmark; 403 while in review or once the request is deferred or cancelled.
     */
    public function authorize(EarmarkPolicy $policy): bool
    {
        $purchaseRequest = $this->route('purchaseRequest');

        abort_unless($purchaseRequest instanceof PurchaseRequest && filled($purchaseRequest->earmark_id), 404);

        return $this->user() !== null && $policy->amend($this->user(), $purchaseRequest);
    }

    /**
     * Amendable fields only. Procurement type, PR title and the approved total are not
     * amendable; the total follows the line total when lines change.
     *
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'fund_cluster_code' => $this->fundClusterRule(required: true),
            'fund_details' => ['nullable', 'string', 'max:255'],
            'legal_basis' => ['required', 'string', 'max:255'],
            'earmark_programs_activities' => ['required', 'string', 'max:1000'],
            'earmark_responsibility_center' => ['required', 'string', 'max:255'],
            'earmark_date_to' => ['required', 'date', 'after_or_equal:'.$this->earmarkStartDate()],
            ...$this->objectOfExpenditureRules(),
            'remarks' => ['nullable', 'string', 'max:2000'],
            'amendment_reason' => ['required', 'string', 'min:5', 'max:1000'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            ...$this->earmarkFieldMessages(),
            'amendment_reason.required' => 'Give a reason for this amendment.',
            'amendment_reason.min' => 'The reason for amendment must be at least 5 characters.',
        ];
    }

    /**
     * @return array<int, callable(Validator): void>
     */
    public function after(): array
    {
        return [
            function (Validator $validator): void {
                if ($validator->errors()->has('earmark_object_expenditures.*')) {
                    return;
                }

                $rows = $this->input('earmark_object_expenditures');
                $rows = is_array($rows) ? $rows : null;

                if (ObjectOfExpenditureNormalizer::hasAmounts($rows) && ObjectOfExpenditureNormalizer::sumCentavos($rows) === 0) {
                    $validator->errors()->add(
                        'earmark_object_expenditures',
                        'Line amounts must add up to more than zero, because they replace the approved total.',
                    );
                }
            },
        ];
    }

    private function earmarkStartDate(): string
    {
        $purchaseRequest = $this->route('purchaseRequest');

        if ($purchaseRequest instanceof PurchaseRequest) {
            $start = $purchaseRequest->earmark_date ?? $purchaseRequest->earmark_approved_at;

            if ($start !== null) {
                return $start->toDateString();
            }
        }

        return today()->toDateString();
    }
}
