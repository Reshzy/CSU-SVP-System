<?php

namespace App\Actions\Ceo;

use App\Models\PurchaseRequest;
use App\Models\User;
use App\Notifications\PurchaseRequestStatusUpdated;
use App\Services\PurchaseRequestActivityLogger;
use App\Services\WorkflowRouter;
use App\Support\Ceo\CeoDecisionConflict;
use Illuminate\Support\Facades\DB;

/**
 * Defers (rejects) a purchase request at CEO approval. The observer releases the department
 * budget reservation when the status changes to rejected.
 */
class DeferPurchaseRequest
{
    public function __construct(
        private WorkflowRouter $workflowRouter,
        private PurchaseRequestActivityLogger $activityLogger,
    ) {}

    /**
     * @throws CeoDecisionConflict when the request is no longer waiting for the CEO
     */
    public function handle(PurchaseRequest $purchaseRequest, User $executive, string $reason): PurchaseRequest
    {
        $reason = trim($reason);

        $deferred = DB::transaction(function () use ($purchaseRequest, $executive, $reason): PurchaseRequest {
            $locked = PurchaseRequest::query()->whereKey($purchaseRequest->id)->lockForUpdate()->firstOrFail();

            if ($locked->status !== ApprovePurchaseRequest::REVIEW_STATUS || $locked->is_archived) {
                throw new CeoDecisionConflict($locked);
            }

            $enteredReviewAt = $locked->status_updated_at;

            $locked->fill([
                'status' => 'rejected',
                'rejection_reason' => $reason,
                'rejected_by' => $executive->id,
                'rejected_at' => now(),
            ])->save();

            $this->workflowRouter->closeStep($locked, ApprovePurchaseRequest::STEP_NAME, $executive, 'rejected', $enteredReviewAt, $reason);

            $this->activityLogger->log(
                $locked,
                'rejected',
                "Deferred by Executive Officer: {$reason}",
                oldValue: ['status' => ApprovePurchaseRequest::REVIEW_STATUS],
                newValue: ['status' => 'rejected', 'rejection_reason' => $reason],
            );

            return $locked;
        });

        DB::afterCommit(function () use ($deferred): void {
            $deferred->requester?->notify(new PurchaseRequestStatusUpdated($deferred, ApprovePurchaseRequest::REVIEW_STATUS));
        });

        return $deferred;
    }
}
