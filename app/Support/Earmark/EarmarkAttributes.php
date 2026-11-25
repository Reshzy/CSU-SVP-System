<?php

namespace App\Support\Earmark;

use App\Models\PurchaseRequest;

/**
 * Maps validated earmark input to purchase request columns. The server always recomputes
 * derived values (funding source, normalized lines, total format) and ignores client copies.
 */
class EarmarkAttributes
{
    /**
     * Plain text inputs that map one-to-one to a column.
     *
     * @var list<string>
     */
    private const TEXT_FIELDS = [
        'fund_cluster_code',
        'fund_details',
        'legal_basis',
        'earmark_programs_activities',
        'earmark_responsibility_center',
        'earmark_date_to',
    ];

    /**
     * Column values for the keys present in $input. Keys that are absent are left untouched.
     *
     * @param  array<string, mixed>  $input
     * @return array<string, mixed>
     */
    public static function fromInput(PurchaseRequest $purchaseRequest, array $input): array
    {
        $attributes = [];

        foreach (self::TEXT_FIELDS as $field) {
            if (array_key_exists($field, $input)) {
                $attributes[$field] = self::clean($input[$field]);
            }
        }

        if (array_key_exists('procurement_type', $input)) {
            $attributes['procurement_type'] = ProcurementTypes::normalize($input['procurement_type']);
        }

        if (array_key_exists('fund_cluster_code', $attributes) && $attributes['fund_cluster_code'] === null) {
            $attributes['fund_details'] = null;
        }

        if (array_key_exists('fund_cluster_code', $attributes) || array_key_exists('fund_details', $attributes)) {
            $attributes['funding_source'] = FundingSource::format(
                array_key_exists('fund_cluster_code', $attributes) ? $attributes['fund_cluster_code'] : $purchaseRequest->fund_cluster_code,
                array_key_exists('fund_details', $attributes) ? $attributes['fund_details'] : $purchaseRequest->fund_details,
            );
        }

        if (array_key_exists('earmark_object_expenditures', $input)) {
            $rows = $input['earmark_object_expenditures'];
            $attributes['earmark_object_expenditures'] = ObjectOfExpenditureNormalizer::normalize(is_array($rows) ? $rows : null);
        }

        if (array_key_exists('remarks', $input)) {
            $attributes['current_step_notes'] = self::clean($input['remarks']);
        }

        if (array_key_exists('approved_budget_total', $input) && self::clean($input['approved_budget_total']) !== null) {
            $attributes['estimated_total'] = Money::fromCentavos(Money::toCentavos($input['approved_budget_total']));
        }

        return $attributes;
    }

    private static function clean(mixed $value): ?string
    {
        if ($value === null) {
            return null;
        }

        $value = trim((string) $value);

        return $value === '' ? null : $value;
    }
}
