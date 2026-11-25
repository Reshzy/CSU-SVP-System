<?php

namespace App\Concerns;

use App\Support\Earmark\FundingSource;
use App\Support\Earmark\Money;
use App\Support\Earmark\ObjectOfExpenditureNormalizer;
use App\Support\Earmark\ProcurementTypes;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

/**
 * Field rules and messages shared by the earmark approve, amend and draft form requests.
 */
trait ValidatesEarmarkFields
{
    /**
     * @return array<string, array<int, mixed>>
     */
    protected function objectOfExpenditureRules(): array
    {
        return [
            'earmark_object_expenditures' => ['nullable', 'array', 'max:100'],
            'earmark_object_expenditures.*.code' => ['nullable', 'string', 'max:50'],
            'earmark_object_expenditures.*.description' => ['nullable', 'string', 'max:255'],
            'earmark_object_expenditures.*.amount' => ['nullable', 'numeric', 'min:0', 'decimal:0,2'],
        ];
    }

    /**
     * @return array<int, mixed>
     */
    protected function fundClusterRule(bool $required): array
    {
        return [$required ? 'required' : 'nullable', 'string', Rule::in(FundingSource::codes())];
    }

    /**
     * @return array<int, mixed>
     */
    protected function procurementTypeRule(bool $required): array
    {
        return [$required ? 'required' : 'nullable', 'string', 'max:'.ProcurementTypes::MAX_LENGTH];
    }

    /**
     * @return array<string, string>
     */
    protected function earmarkFieldMessages(): array
    {
        return [
            'approved_budget_total.required' => 'The approved budget total is required.',
            'approved_budget_total.numeric' => 'The approved budget total must be a number.',
            'approved_budget_total.gt' => 'The approved budget total must be greater than zero.',
            'approved_budget_total.min' => 'The approved budget total cannot be negative.',
            'approved_budget_total.decimal' => 'The approved budget total can have at most 2 decimal places.',
            'fund_cluster_code.required' => 'Select a fund cluster.',
            'fund_cluster_code.in' => 'The selected fund cluster is invalid.',
            'procurement_type.required' => 'Pick or type a procurement type.',
            'procurement_type.max' => 'The procurement type may not be longer than '.ProcurementTypes::MAX_LENGTH.' characters.',
            'legal_basis.required' => 'The legal basis is required.',
            'legal_basis.max' => 'The legal basis may not be longer than 255 characters.',
            'earmark_programs_activities.required' => 'The programs, projects and activities are required.',
            'earmark_responsibility_center.required' => 'The responsibility center is required.',
            'earmark_date_to.required' => 'The earmark end date is required.',
            'earmark_date_to.after_or_equal' => 'The earmark end date must be on or after the earmark date.',
            'earmark_object_expenditures.*.code.max' => 'Line :position: code may not be longer than 50 characters.',
            'earmark_object_expenditures.*.description.max' => 'Line :position: description may not be longer than 255 characters.',
            'earmark_object_expenditures.*.amount.numeric' => 'Line :position: amount must be a number of 0 or more.',
            'earmark_object_expenditures.*.amount.min' => 'Line :position: amount must be a number of 0 or more.',
            'earmark_object_expenditures.*.amount.decimal' => 'Line :position: amount can have at most 2 decimal places.',
        ];
    }

    /**
     * When any line has an amount, the approved total must equal the line total to the centavo.
     */
    protected function ensureApprovedTotalMatchesLines(Validator $validator): void
    {
        if ($validator->errors()->hasAny(['approved_budget_total', 'earmark_object_expenditures.*'])) {
            return;
        }

        $rows = $this->input('earmark_object_expenditures');
        $rows = is_array($rows) ? $rows : null;

        if (! ObjectOfExpenditureNormalizer::hasAmounts($rows)) {
            return;
        }

        $lineTotal = ObjectOfExpenditureNormalizer::sumCentavos($rows);

        if (Money::toCentavos($this->input('approved_budget_total')) !== $lineTotal) {
            $validator->errors()->add(
                'approved_budget_total',
                'The approved total must equal the object of expenditures total (₱'.number_format($lineTotal / 100, 2).').',
            );
        }
    }
}
