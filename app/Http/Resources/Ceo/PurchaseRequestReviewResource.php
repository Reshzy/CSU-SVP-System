<?php

namespace App\Http\Resources\Ceo;

use App\Actions\Ceo\ApprovePurchaseRequest;
use App\Models\Document;
use App\Models\PurchaseRequest;
use App\Models\WorkflowApproval;
use App\Support\Earmark\DepartmentBudgetSnapshot;
use App\Support\Earmark\FundingSource;
use App\Support\Earmark\Money;
use App\Support\Earmark\ObjectOfExpenditureNormalizer;
use App\Support\PurchaseRequestItemRows;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Inertia\DeferProp;
use Inertia\Inertia;

/**
 * Page props for the CEO's purchase request review: the request, the earmark the Budget Office
 * approved and, once decided, the CEO's decision. Money is sent as two-decimal strings.
 *
 * @mixin PurchaseRequest
 */
class PurchaseRequestReviewResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        /** @var PurchaseRequest $purchaseRequest */
        $purchaseRequest = $this->resource;
        $purchaseRequest->loadMissing([
            'items',
            'documents',
            'requester:id,name',
            'department:id,name',
            'earmarkApprovedBy:id,name',
            'ceoDecision.decidedBy:id,name',
        ]);

        $isPending = $purchaseRequest->status === ApprovePurchaseRequest::REVIEW_STATUS && ! $purchaseRequest->is_archived;

        return [
            'purchaseRequest' => [
                'id' => $purchaseRequest->id,
                'pr_number' => $purchaseRequest->pr_number,
                'pr_title' => $purchaseRequest->pr_title,
                'status' => $purchaseRequest->status,
                'status_label' => $purchaseRequest->statusLabel(),
                'status_updated_at' => $purchaseRequest->status_updated_at?->toIso8601String(),
                'created_at' => $purchaseRequest->created_at?->toIso8601String(),
                'submitted_at' => $purchaseRequest->submitted_at?->toIso8601String(),
                'date_needed' => $purchaseRequest->date_needed?->toDateString(),
                'purpose' => $purchaseRequest->purpose,
                'justification' => $purchaseRequest->justification,
                'estimated_total' => Money::fromCentavos(Money::toCentavos($purchaseRequest->estimated_total)),
                'items_total' => Money::fromCentavos(Money::toCentavos($purchaseRequest->calculateTotalCost())),
                'requester' => $purchaseRequest->requester?->only(['id', 'name']),
                'department' => $purchaseRequest->department?->only(['id', 'name']),
                'items' => PurchaseRequestItemRows::from($purchaseRequest->items),
                'documents' => $purchaseRequest->documents
                    ->sortByDesc('id')
                    ->map(fn (Document $document): array => $this->documentRow($document))
                    ->values()
                    ->all(),
            ],
            'earmark' => $this->earmark($purchaseRequest),
            'decision' => $isPending ? null : $this->decision($purchaseRequest),
            // Informational only: the real number is minted inside the approve transaction.
            'nextResolutionNumber' => $isPending
                ? ($purchaseRequest->resolution_number ?: PurchaseRequest::generateNextResolutionNumber())
                : null,
            'can' => ['decide' => $isPending],
        ];
    }

    /**
     * Context loaded after first paint, so the page never waits on aggregate queries.
     *
     * @return array{departmentBudget: DeferProp, activities: DeferProp}
     */
    public function deferredProps(): array
    {
        /** @var PurchaseRequest $purchaseRequest */
        $purchaseRequest = $this->resource;

        return [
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
    private function earmark(PurchaseRequest $purchaseRequest): array
    {
        $lines = ObjectOfExpenditureNormalizer::normalize($purchaseRequest->earmark_object_expenditures) ?? [];

        return [
            'earmark_id' => $purchaseRequest->earmark_id,
            'earmark_date' => $purchaseRequest->earmark_date?->toDateString(),
            'earmark_date_to' => $purchaseRequest->earmark_date_to?->toDateString(),
            'fund' => FundingSource::format($purchaseRequest->fund_cluster_code, $purchaseRequest->fund_details) ?? $purchaseRequest->funding_source,
            'procurement_type' => $purchaseRequest->procurement_type,
            'legal_basis' => $purchaseRequest->legal_basis,
            'programs_activities' => $purchaseRequest->earmark_programs_activities,
            'responsibility_center' => $purchaseRequest->earmark_responsibility_center,
            'lines' => $lines,
            'lines_total' => Money::fromCentavos(ObjectOfExpenditureNormalizer::sumCentavos($lines)),
            'remarks' => $purchaseRequest->current_step_notes,
            'approved_at' => $purchaseRequest->earmark_approved_at?->toIso8601String(),
            'approved_by' => $purchaseRequest->earmarkApprovedBy?->name,
        ];
    }

    /**
     * The CEO's decision, from the closed workflow step, or from the request itself for
     * approvals recorded before the step was closed.
     *
     * @return array{outcome: 'approved'|'deferred', decided_at: string|null, decided_by: string|null, reason: string|null, resolution_number: string|null, resolution_url: string|null}|null
     */
    private function decision(PurchaseRequest $purchaseRequest): ?array
    {
        $step = $purchaseRequest->ceoDecision;
        $resolution = $purchaseRequest->documents
            ->where('document_type', 'bac_resolution')
            ->sortByDesc('id')
            ->first();

        $shared = [
            'resolution_number' => $purchaseRequest->resolution_number,
            'resolution_url' => $resolution instanceof Document ? route('files.show', $resolution) : null,
        ];

        if ($step instanceof WorkflowApproval && in_array($step->status, ['approved', 'rejected'], true)) {
            return [
                'outcome' => $step->status === 'approved' ? 'approved' : 'deferred',
                'decided_at' => $step->decided_at?->toIso8601String(),
                'decided_by' => $step->decidedBy?->name,
                'reason' => $step->status === 'rejected' ? ($step->comments ?? $purchaseRequest->rejection_reason) : null,
                ...$shared,
            ];
        }

        if (filled($purchaseRequest->resolution_number)) {
            return [
                'outcome' => 'approved',
                'decided_at' => $purchaseRequest->approved_at?->toIso8601String(),
                'decided_by' => null,
                'reason' => null,
                ...$shared,
            ];
        }

        return null;
    }

    /**
     * @return array{id: int, title: string, document_type: string, file_name: string, file_size: int|null, created_at: string|null, url: string}
     */
    private function documentRow(Document $document): array
    {
        return [
            'id' => $document->id,
            'title' => $document->title,
            'document_type' => $document->document_type,
            'file_name' => $document->file_name,
            'file_size' => $document->file_size,
            'created_at' => $document->created_at?->toIso8601String(),
            'url' => route('files.show', $document),
        ];
    }
}
