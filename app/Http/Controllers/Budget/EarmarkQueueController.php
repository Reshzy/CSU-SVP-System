<?php

namespace App\Http\Controllers\Budget;

use App\Http\Controllers\Controller;
use App\Http\Requests\Budget\EarmarkQueueRequest;
use App\Models\Department;
use App\Models\PurchaseRequest;
use App\Policies\EarmarkPolicy;
use App\Support\Earmark\Money;
use App\Support\ListQuery;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Inertia\Inertia;
use Inertia\Response;

class EarmarkQueueController extends Controller
{
    public function index(EarmarkQueueRequest $request): Response
    {
        $tab = $request->tab();

        return Inertia::render('budget/purchase-requests/index', [
            'tab' => $tab,
            'counts' => $this->counts(),
            'pending' => $tab === 'pending' ? $this->pending($request) : null,
            'earmarked' => $tab === 'earmarked' ? $this->earmarked($request) : null,
            'filters' => ListQuery::snapshot($request, [
                'tab' => $tab,
                'department' => $request->validated('department'),
                'status' => $tab === 'earmarked' ? $request->statusFilter() : null,
            ]),
            'departments' => Department::query()->orderBy('name')->get(['id', 'name']),
            'ageWarningDays' => (int) config('earmark.age_warning_days'),
        ]);
    }

    /**
     * Pending requests, longest-waiting first.
     */
    private function pending(EarmarkQueueRequest $request): LengthAwarePaginator
    {
        $warningDays = (int) config('earmark.age_warning_days');

        return ListQuery::paginate(
            $this->baseQuery()->where('status', EarmarkPolicy::REVIEW_STATUS),
            $request,
            [
                'searchable' => ['pr_number', 'pr_title', 'purpose', 'requester.name', 'department.name'],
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
            'draft_saved_at' => $purchaseRequest->earmark_draft_saved_at?->toIso8601String(),
        ]);
    }

    /**
     * Requests with an earmark number that have left review, newest earmark first.
     */
    private function earmarked(EarmarkQueueRequest $request): LengthAwarePaginator
    {
        $query = $this->baseQuery()
            ->whereNotNull('earmark_id')
            ->where('status', '!=', EarmarkPolicy::REVIEW_STATUS)
            ->withMax(['activities as last_amended_at' => fn (Builder $activities) => $activities->where('action', 'earmark_amended')], 'created_at');

        match ($request->statusFilter()) {
            'active' => $query->whereNotIn('status', EarmarkPolicy::CLOSED_STATUSES),
            'completed' => $query->where('status', 'completed'),
            'closed' => $query->whereIn('status', EarmarkPolicy::CLOSED_STATUSES),
            default => null,
        };

        return ListQuery::paginate($query, $request, [
            'searchable' => ['earmark_id', 'pr_number', 'pr_title', 'requester.name', 'department.name'],
            'sortable' => [
                'earmark_id' => 'earmark_id',
                'pr_number' => 'pr_number',
                'status' => 'status',
                'estimated_total' => 'estimated_total',
                'earmarked_on' => 'earmark_approved_at',
            ],
            'equals' => ['department' => 'department_id'],
            'defaultSort' => 'earmark_approved_at',
            'defaultDirection' => 'desc',
            'defaultPerPage' => 15,
        ])->through(fn (PurchaseRequest $purchaseRequest): array => [
            ...$this->row($purchaseRequest),
            'earmark_id' => $purchaseRequest->earmark_id,
            'earmarked_on' => $purchaseRequest->earmark_approved_at?->toIso8601String(),
            'last_amended_at' => $purchaseRequest->getAttribute('last_amended_at'),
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
     * @return array<string, mixed>
     */
    private function row(PurchaseRequest $purchaseRequest): array
    {
        return [
            'id' => $purchaseRequest->id,
            'pr_number' => $purchaseRequest->pr_number,
            'pr_title' => $purchaseRequest->pr_title,
            'purpose' => $purchaseRequest->purpose,
            'status' => $purchaseRequest->status,
            'estimated_total' => Money::fromCentavos(Money::toCentavos($purchaseRequest->estimated_total)),
            'requester' => $purchaseRequest->requester?->name,
            'department' => $purchaseRequest->department?->name,
        ];
    }

    /**
     * Tab badges: everything pending, and active earmarks.
     *
     * @return array{pending: int, earmarked: int}
     */
    private function counts(): array
    {
        $closed = "'".implode("','", EarmarkPolicy::CLOSED_STATUSES)."'";
        $review = EarmarkPolicy::REVIEW_STATUS;

        $row = PurchaseRequest::query()
            ->where('is_archived', false)
            ->selectRaw("sum(case when status = '{$review}' then 1 else 0 end) as pending")
            ->selectRaw("sum(case when earmark_id is not null and status <> '{$review}' and status not in ({$closed}) then 1 else 0 end) as earmarked")
            ->first();

        return [
            'pending' => (int) $row?->getAttribute('pending'),
            'earmarked' => (int) $row?->getAttribute('earmarked'),
        ];
    }
}
