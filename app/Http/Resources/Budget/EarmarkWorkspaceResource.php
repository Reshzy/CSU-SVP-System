<?php

namespace App\Http\Resources\Budget;

use App\Enums\ProcurementType;
use App\Models\PurchaseRequest;
use App\Models\PurchaseRequestItem;
use App\Models\User;
use App\Policies\EarmarkPolicy;
use App\Support\Earmark\DepartmentBudgetSnapshot;
use App\Support\Earmark\EarmarkSuggestions;
use App\Support\Earmark\FundingSource;
use App\Support\Earmark\Money;
use App\Support\Earmark\ObjectOfExpenditureNormalizer;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Collection;
use Inertia\DeferProp;
use Inertia\Inertia;

/**
 * Page props for the earmark workspace (review and amend modes). Money is sent as
 * two-decimal strings, never floats.
 *
 * @mixin PurchaseRequest
 */
class EarmarkWorkspaceResource extends JsonResource
{
    /**
     * @param  'review'|'amend'  $mode
     */
    public function __construct(PurchaseRequest $resource, private string $mode, private User $viewer)
    {
        parent::__construct($resource);
    }

    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        /** @var PurchaseRequest $purchaseRequest */
        $purchaseRequest = $this->resource;
        $purchaseRequest->loadMissing([
            'items',
            'requester:id,name',
            'department:id,name',
            'earmarkApprovedBy:id,name',
        ]);

        return [
            'mode' => $this->mode,
            'purchaseRequest' => [
                'id' => $purchaseRequest->id,
                'pr_number' => $purchaseRequest->pr_number,
                'pr_title' => $purchaseRequest->pr_title,
                'earmark_id' => $purchaseRequest->earmark_id,
                'status' => $purchaseRequest->status,
                'status_label' => $purchaseRequest->statusLabel(),
                'status_updated_at' => $purchaseRequest->status_updated_at?->toIso8601String(),
                'created_at' => $purchaseRequest->created_at?->toIso8601String(),
                'purpose' => $purchaseRequest->purpose,
                'procurement_type' => $purchaseRequest->procurement_type,
                'estimated_total' => Money::fromCentavos(Money::toCentavos($purchaseRequest->estimated_total)),
                'items_total' => Money::fromCentavos(Money::toCentavos($purchaseRequest->calculateTotalCost())),
                'earmark_date' => $purchaseRequest->earmark_date?->toDateString(),
                'requester' => $purchaseRequest->requester?->only(['id', 'name']),
                'department' => $purchaseRequest->department?->only(['id', 'name']),
                'items' => $this->itemRows($purchaseRequest->items),
                'draft_saved_at' => $purchaseRequest->earmark_draft_saved_at?->toIso8601String(),
            ],
            'form' => $this->initialForm($purchaseRequest),
            'options' => [
                'fundClusters' => FundingSource::options(),
                'fundDetailPresets' => FundingSource::presets(),
                'procurementTypes' => ProcurementType::options(),
                'earmarkStartDate' => $purchaseRequest->earmarkStartDate()->toDateString(),
                // Informational only: the real number is minted inside the approve transaction.
                'nextEarmarkNumber' => $this->mode === 'review' ? PurchaseRequest::generateNextEarmarkId() : null,
            ],
            'approval' => $purchaseRequest->earmark_approved_at === null ? null : [
                'approved_at' => $purchaseRequest->earmark_approved_at->toIso8601String(),
                'approved_by' => $purchaseRequest->earmarkApprovedBy?->name,
            ],
            'can' => app(EarmarkPolicy::class)->abilities($this->viewer, $purchaseRequest),
        ];
    }

    /**
     * Rail data loaded after first paint, so the form never waits on aggregate queries.
     *
     * @return array{suggestions: DeferProp, departmentBudget: DeferProp, activities: DeferProp}
     */
    public function deferredProps(): array
    {
        /** @var PurchaseRequest $purchaseRequest */
        $purchaseRequest = $this->resource;

        return [
            'suggestions' => Inertia::defer(fn (): array => EarmarkSuggestions::all()),
            'departmentBudget' => Inertia::defer(fn (): array => DepartmentBudgetSnapshot::for($purchaseRequest)),
            'activities' => Inertia::defer(fn () => $purchaseRequest->activities()
                ->with('user:id,name')
                ->latest('id')
                ->get(['id', 'purchase_request_id', 'user_id', 'action', 'description', 'old_value', 'new_value', 'created_at'])),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function initialForm(PurchaseRequest $purchaseRequest): array
    {
        $lines = ObjectOfExpenditureNormalizer::normalize($purchaseRequest->earmark_object_expenditures) ?? [];
        $lineTotal = ObjectOfExpenditureNormalizer::sumCentavos($lines);
        $approvedTotal = $lineTotal > 0 ? $lineTotal : Money::toCentavos($purchaseRequest->estimated_total);

        return [
            'approved_budget_total' => Money::fromCentavos($approvedTotal),
            'earmark_date_to' => $purchaseRequest->earmark_date_to?->toDateString(),
            'fund_cluster_code' => $purchaseRequest->fund_cluster_code,
            'fund_details' => $purchaseRequest->fund_details,
            'procurement_type' => $purchaseRequest->procurement_type,
            'pr_title' => $purchaseRequest->pr_title,
            'legal_basis' => $purchaseRequest->legal_basis,
            'earmark_programs_activities' => $purchaseRequest->earmark_programs_activities,
            'earmark_responsibility_center' => $purchaseRequest->earmark_responsibility_center,
            'earmark_object_expenditures' => $lines,
            'remarks' => $purchaseRequest->current_step_notes,
        ];
    }

    /**
     * Lots with their children nested, then standalone items, in entry order.
     *
     * @param  Collection<int, PurchaseRequestItem>  $items
     * @return list<array<string, mixed>>
     */
    private function itemRows(Collection $items): array
    {
        $children = $items->whereNotNull('parent_lot_id')->groupBy('parent_lot_id');

        return $items
            ->whereNull('parent_lot_id')
            ->sortBy('id')
            ->map(fn (PurchaseRequestItem $item): array => [
                ...$this->itemRow($item),
                'children' => $item->is_lot
                    ? $children->get($item->id, collect())->sortBy('id')->map(fn (PurchaseRequestItem $child): array => $this->itemRow($child))->values()->all()
                    : [],
            ])
            ->values()
            ->all();
    }

    /**
     * @return array<string, mixed>
     */
    private function itemRow(PurchaseRequestItem $item): array
    {
        $unitCost = Money::toCentavos($item->estimated_unit_cost);

        return [
            'id' => $item->id,
            'kind' => $item->is_lot ? 'lot' : ($item->parent_lot_id !== null ? 'lot_child' : 'item'),
            'name' => $item->is_lot ? ($item->lot_name ?? $item->item_name ?? 'Lot') : ($item->item_name ?? ''),
            'unit' => $item->is_lot ? 'lot' : $item->unit_of_measure,
            'quantity' => $item->quantity_requested,
            'unit_cost' => Money::fromCentavos($unitCost),
            'total_cost' => Money::fromCentavos($unitCost * (int) $item->quantity_requested),
        ];
    }
}
