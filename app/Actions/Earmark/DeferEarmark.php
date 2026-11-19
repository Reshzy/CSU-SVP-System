<?php

namespace App\Actions\Earmark;

use App\Models\PurchaseRequest;
use App\Models\User;
use App\Models\WorkflowApproval;
use App\Notifications\PurchaseRequestStatusUpdated;
use App\Policies\EarmarkPolicy;
use App\Services\PurchaseRequestActivityLogger;
use App\Services\WorkflowRouter;
use App\Support\Earmark\EarmarkStateConflict;
use Illuminate\Support\Facades\DB;

/**
 * Defers (rejects) a purchase request at Budget Office review. The observer releases the
 * department budget reservation when the status changes to rejected.
 */
class DeferEarmark
{
    public function __construct(
        private EarmarkPolicy $policy,
        private WorkflowRouter $workflowRouter,
        private PurchaseRequestActivityLogger $activityLogger,
    ) {}

    /**
     * @throws EarmarkStateConflict when the request left Budget Office review first
     */
    public function handle(PurchaseRequest $purchaseRequest, User $officer, string $reason, ?string $remarks = null): PurchaseRequest
    {
        $reason = trim($reason);
        $remarks = filled($remarks) ? trim((string) $remarks) : null;

        $deferred = DB::transaction(function () use ($purchaseRequest, $officer, $reason, $remarks): PurchaseRequest {
            $locked = PurchaseRequest::query()->whereKey($purchaseRequest->id)->lockForUpdate()->firstOrFail();

            if (! $this->policy->defer($officer, $locked)) {
                throw new EarmarkStateConflict($locked);
            }

            $enteredReviewAt = $locked->status_updated_at;

            $locked->fill([
                'status' => 'rejected',
                'rejection_reason' => $reason,
                'rejected_by' => $officer->id,
                'rejected_at' => now(),
                ...($remarks !== null ? ['current_step_notes' => $remarks] : []),
            ])->save();

            $step = WorkflowApproval::query()->firstOrNew([
                'purchase_request_id' => $locked->id,
                'step_name' => ApproveEarmark::STEP_NAME,
            ]);

            $step->fill([
                'step_order' => $this->workflowRouter->getStepOrder()[ApproveEarmark::STEP_NAME],
                'approver_id' => $step->approver_id ?? $officer->id,
                'approved_by' => $officer->id,
                'status' => 'rejected',
                'comments' => $reason,
                'remarks' => $remarks,
                'assigned_at' => $step->assigned_at ?? $enteredReviewAt ?? now(),
                'decided_at' => now(),
            ])->save();

            $this->activityLogger->log(
                $locked,
                'rejected',
                "Deferred by Budget Office: {$reason}",
                oldValue: ['status' => EarmarkPolicy::REVIEW_STATUS],
                newValue: ['status' => 'rejected', 'rejection_reason' => $reason],
            );

            return $locked;
        });

        DB::afterCommit(function () use ($deferred): void {
            $deferred->requester?->notify(new PurchaseRequestStatusUpdated($deferred, EarmarkPolicy::REVIEW_STATUS));
        });

        return $deferred;
    }
}
