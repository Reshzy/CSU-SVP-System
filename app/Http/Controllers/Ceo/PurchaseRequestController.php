<?php

namespace App\Http\Controllers\Ceo;

use App\Actions\Ceo\ApprovePurchaseRequest;
use App\Actions\Ceo\DeferPurchaseRequest;
use App\Concerns\FlashesToasts;
use App\Http\Controllers\Controller;
use App\Http\Requests\Ceo\DecidePurchaseRequestRequest;
use App\Http\Requests\Ceo\PurchaseRequestQueueRequest;
use App\Http\Resources\Ceo\PurchaseRequestReviewResource;
use App\Models\Department;
use App\Models\PurchaseRequest;
use App\Support\Ceo\CeoDecisionConflict;
use App\Support\Earmark\Money;
use App\Support\ListQuery;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class PurchaseRequestController extends Controller
{
    use FlashesToasts;

    /**
     * Workflow step statuses that mean the CEO has decided.
     */
    private const DECIDED_STEP_STATUSES = ['approved', 'rejected'];

    public function index(PurchaseRequestQueueRequest $request): Response
    {
        $tab = $request->tab();

        return Inertia::render('ceo/purchase-requests/index', [
            'tab' => $tab,
            'counts' => $this->counts(),
            'pending' => $tab === 'pending' ? $this->pending($request) : null,
            'decided' => $tab === 'decided' ? $this->decided($request) : null,
            'filters' => ListQuery::snapshot($request, [
                'tab' => $tab,
                'department' => $request->validated('department'),
                'decision' => $request->decisionFilter(),
            ]),
            'departments' => Department::query()->orderBy('name')->get(['id', 'name']),
            'ageWarningDays' => (int) config('earmark.age_warning_days'),
        ]);
    }

    public function show(Request $request, PurchaseRequest $purchaseRequest): Response
    {
        abort_unless($this->isReviewable($purchaseRequest), 403);

        $review = new PurchaseRequestReviewResource($purchaseRequest);

        return Inertia::render('ceo/purchase-requests/show', [
            ...$review->resolve($request),
            ...$review->deferredProps(),
        ]);
    }

    public function update(
        DecidePurchaseRequestRequest $request,
        PurchaseRequest $purchaseRequest,
        ApprovePurchaseRequest $approvePurchaseRequest,
        DeferPurchaseRequest $deferPurchaseRequest,
    ): RedirectResponse {
        try {
            if ($request->isApproval()) {
                $approved = $approvePurchaseRequest->handle($purchaseRequest, $request->user());

                $this->toast("{$approved->pr_number} approved and sent to BAC. Resolution {$approved->resolution_number}.");
            } else {
                $deferred = $deferPurchaseRequest->handle($purchaseRequest, $request->user(), $request->validated('rejection_reason'));

                $this->toast("{$deferred->pr_number} deferred. The requester was notified.");
            }
        } catch (CeoDecisionConflict $conflict) {
            $this->toast($conflict->getMessage(), 'error');
        }

        return redirect()->route('ceo.purchase-requests.index');
    }

    /**
     * Waiting for the CEO now, or already decided by the CEO.
     */
    private function isReviewable(PurchaseRequest $purchaseRequest): bool
    {
        return $purchaseRequest->status === ApprovePurchaseRequest::REVIEW_STATUS
            || filled($purchaseRequest->resolution_number)
            || $purchaseRequest->ceoDecision()->whereIn('status', self::DECIDED_STEP_STATUSES)->exists();
    }

    /**
     * Requests waiting for a decision, longest-waiting first.
     */
    private function pending(PurchaseRequestQueueRequest $request): LengthAwarePaginator
    {
        $warningDays = (int) config('earmark.age_warning_days');

        return ListQuery::paginate(
            $this->baseQuery()->where('status', ApprovePurchaseRequest::REVIEW_STATUS),
            $request,
            [
                'searchable' => ['pr_number', 'pr_title', 'purpose', 'earmark_id', 'requester.name', 'department.name'],
                'sortable' => [
                    'age' => 'status_updated_at',
                    'pr_number' => 'pr_number',
                    'estimated_total' => 'estimated_total',
                ],
                'equals' => ['department' => 'department_id'],
                'defaultSort' => 'status_updated_at',
                'defaultDirection' => 'asc',
                'defaultPerPage' => 15,
            ],
        )->through(fn (PurchaseRequest $purchaseRequest): array => [
            ...$this->row($purchaseRequest),
            'age_days' => (int) $purchaseRequest->status_updated_at?->diffInDays(now()),
            'is_overdue' => $purchaseRequest->status_updated_at !== null
                && $purchaseRequest->status_updated_at->diffInWeekdays(now()) >= $warningDays,
        ]);
    }

    /**
     * Requests the CEO approved or deferred, newest decision first.
     */
    private function decided(PurchaseRequestQueueRequest $request): LengthAwarePaginator
    {
        $statuses = match ($request->decisionFilter()) {
            'approved' => ['approved'],
            'deferred' => ['rejected'],
            default => self::DECIDED_STEP_STATUSES,
        };

        $query = $this->baseQuery()
            ->whereHas('ceoDecision', fn (Builder $step) => $step->whereIn('status', $statuses))
            ->with('ceoDecision.decidedBy:id,name')
            ->withMax('ceoDecision as ceo_decided_at', 'decided_at');

        return ListQuery::paginate($query, $request, [
            'searchable' => ['pr_number', 'pr_title', 'purpose', 'earmark_id', 'resolution_number', 'requester.name', 'department.name'],
            'sortable' => [
                'decided_at' => 'ceo_decided_at',
                'pr_number' => 'pr_number',
                'status' => 'status',
                'estimated_total' => 'estimated_total',
            ],
            'equals' => ['department' => 'department_id'],
            'defaultSort' => 'ceo_decided_at',
            'defaultDirection' => 'desc',
            'defaultPerPage' => 15,
        ])->through(fn (PurchaseRequest $purchaseRequest): array => [
            ...$this->row($purchaseRequest),
            'decision' => $purchaseRequest->ceoDecision?->status === 'approved' ? 'approved' : 'deferred',
            'decided_at' => $purchaseRequest->ceoDecision?->decided_at?->toIso8601String(),
            'decided_by' => $purchaseRequest->ceoDecision?->decidedBy?->name,
            'resolution_number' => $purchaseRequest->resolution_number,
        ]);
    }

    /**
     * @return Builder<PurchaseRequest>
     */
    private function baseQuery(): Builder
    {
        return PurchaseRequest::query()
            ->with(['department:id,name', 'requester:id,name'])
            ->where('is_archived', false);
    }

    /**
     * @return array{id: int, pr_number: string|null, pr_title: string|null, purpose: string|null, status: string, earmark_id: string|null, estimated_total: string, requester: string|null, department: string|null}
     */
    private function row(PurchaseRequest $purchaseRequest): array
    {
        return [
            'id' => $purchaseRequest->id,
            'pr_number' => $purchaseRequest->pr_number,
            'pr_title' => $purchaseRequest->pr_title,
            'purpose' => $purchaseRequest->purpose,
            'status' => $purchaseRequest->status,
            'earmark_id' => $purchaseRequest->earmark_id,
            'estimated_total' => Money::fromCentavos(Money::toCentavos($purchaseRequest->estimated_total)),
            'requester' => $purchaseRequest->requester?->name,
            'department' => $purchaseRequest->department?->name,
        ];
    }

    /**
     * Tab badges: everything waiting, and everything the CEO has decided.
     *
     * @return array{pending: int, decided: int}
     */
    private function counts(): array
    {
        return [
            'pending' => PurchaseRequest::query()
                ->where('is_archived', false)
                ->where('status', ApprovePurchaseRequest::REVIEW_STATUS)
                ->count(),
            'decided' => PurchaseRequest::query()
                ->where('is_archived', false)
                ->whereHas('ceoDecision', fn (Builder $step) => $step->whereIn('status', self::DECIDED_STEP_STATUSES))
                ->count(),
        ];
    }
}
