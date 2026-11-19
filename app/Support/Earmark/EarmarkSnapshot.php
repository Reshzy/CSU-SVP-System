<?php

namespace App\Support\Earmark;

use App\Models\PurchaseRequest;

/**
 * The earmark-owned values of a purchase request in comparable, JSON-safe form.
 */
class EarmarkSnapshot
{
    /**
     * Fields that an amendment may change, in display order.
     *
     * @var list<string>
     */
    public const AMENDABLE_FIELDS = [
        'fund_cluster_code',
        'fund_details',
        'funding_source',
        'legal_basis',
        'earmark_date_to',
        'earmark_programs_activities',
        'earmark_responsibility_center',
        'earmark_object_expenditures',
        'estimated_total',
        'current_step_notes',
    ];

    /**
     * @return array<string, mixed>
     */
    public static function of(PurchaseRequest $purchaseRequest): array
    {
        return [
            'earmark_id' => $purchaseRequest->earmark_id,
            'earmark_date' => $purchaseRequest->earmark_date?->toDateString(),
            'earmark_date_to' => $purchaseRequest->earmark_date_to?->toDateString(),
            'estimated_total' => Money::fromCentavos(Money::toCentavos($purchaseRequest->estimated_total)),
            'fund_cluster_code' => $purchaseRequest->fund_cluster_code,
            'fund_details' => $purchaseRequest->fund_details,
            'funding_source' => $purchaseRequest->funding_source,
            'procurement_type' => $purchaseRequest->procurement_type,
            'pr_title' => $purchaseRequest->pr_title,
            'legal_basis' => $purchaseRequest->legal_basis,
            'earmark_programs_activities' => $purchaseRequest->earmark_programs_activities,
            'earmark_responsibility_center' => $purchaseRequest->earmark_responsibility_center,
            'earmark_object_expenditures' => ObjectOfExpenditureNormalizer::normalize($purchaseRequest->earmark_object_expenditures),
            'current_step_notes' => $purchaseRequest->current_step_notes,
        ];
    }
}
