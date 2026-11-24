<?php

namespace App\Support\Earmark;

use App\Models\DepartmentBudget;
use App\Models\PurchaseRequest;

/**
 * Read-only view of the requesting department's budget for the earmark workspace.
 * The fiscal year is the year the purchase request was created (the reservation rule).
 */
class DepartmentBudgetSnapshot
{
    /**
     * @return array{
     *     fiscal_year: int,
     *     exists: bool,
     *     allocated: string,
     *     utilized: string,
     *     reserved: string,
     *     committed: string,
     *     available: string,
     *     utilization_percent: float,
     *     this_pr_reserved_amount: string
     * }
     */
    public static function for(PurchaseRequest $purchaseRequest): array
    {
        $fiscalYear = (int) ($purchaseRequest->created_at ?? now())->format('Y');

        $budget = $purchaseRequest->department_id === null ? null : DepartmentBudget::query()
            ->where('department_id', $purchaseRequest->department_id)
            ->where('fiscal_year', $fiscalYear)
            ->first();

        $allocated = Money::toCentavos($budget?->allocated_budget);
        $utilized = Money::toCentavos($budget?->utilized_budget);
        $reserved = Money::toCentavos($budget?->reserved_budget);
        $committed = $utilized + $reserved;

        return [
            'fiscal_year' => $fiscalYear,
            // Reservations auto-create zero rows, so a zero allocation counts as "not recorded".
            'exists' => $allocated > 0,
            'allocated' => Money::fromCentavos($allocated),
            'utilized' => Money::fromCentavos($utilized),
            'reserved' => Money::fromCentavos($reserved),
            'committed' => Money::fromCentavos($committed),
            'available' => Money::fromCentavos($allocated - $committed),
            'utilization_percent' => $allocated > 0 ? round($committed / $allocated * 100, 1) : 0.0,
            'this_pr_reserved_amount' => Money::fromCentavos(Money::toCentavos($purchaseRequest->calculateTotalCost())),
        ];
    }
}
