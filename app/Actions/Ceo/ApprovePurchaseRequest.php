<?php

namespace App\Actions\Ceo;

use App\Models\PurchaseRequest;
use App\Models\User;
use App\Notifications\PurchaseRequestStatusUpdated;
use App\Services\BacResolutionService;
use App\Services\PurchaseRequestActivityLogger;
use App\Services\WorkflowRouter;
use App\Support\Ceo\CeoDecisionConflict;
use Illuminate\Support\Facades\DB;

/**
 * Approves a purchase request for BAC evaluation: mints the BAC resolution and routes it to the BAC Secretariat.
 */
class ApprovePurchaseRequest
{
    public const REVIEW_STATUS = 'ceo_approval';

    public const STEP_NAME = 'ceo_initial_approval';

    public function __construct(
        private BacResolutionService $resolutionService,
        private WorkflowRouter $workflowRouter,
        private PurchaseRequestActivityLogger $activityLogger,
    ) {}

    /**
     * @throws CeoDecisionConflict when the request is no longer waiting for the CEO
     */
    public function handle(PurchaseRequest $purchaseRequest, User $executive): PurchaseRequest
    {
        $approved = DB::transaction(function () use ($purchaseRequest, $executive): PurchaseRequest {
            $locked = PurchaseRequest::query()->whereKey($purchaseRequest->id)->lockForUpdate()->firstOrFail();

            if ($locked->status !== self::REVIEW_STATUS || $locked->is_archived) {
                throw new CeoDecisionConflict($locked);
            }

            $enteredReviewAt = $locked->status_updated_at;

            $locked->fill([
                'status' => 'bac_evaluation',
                'procurement_method' => 'small_value_procurement',
                'procurement_method_set_at' => now(),
                'procurement_method_set_by' => $executive->id,
                'resolution_number' => $locked->resolution_number ?: PurchaseRequest::generateNextResolutionNumber(),
                'approved_at' => now(),
            ])->save();

            $this->resolutionService->generateResolution($locked);

            $this->workflowRouter->closeStep($locked, self::STEP_NAME, $executive, 'approved', $enteredReviewAt);

            $this->activityLogger->log(
                $locked,
                'approved',
                'Approved by Executive Officer for BAC evaluation.',
                oldValue: ['status' => self::REVIEW_STATUS],
                newValue: [
                    'status' => $locked->status,
                    'procurement_method' => $locked->procurement_method,
                    'resolution_number' => $locked->resolution_number,
                ],
            );

            return $locked;
        });

        DB::afterCommit(function () use ($approved): void {
            $this->workflowRouter->createPendingForRole($approved, 'bac_evaluation', 'BAC Secretariat');
            $approved->requester?->notify(new PurchaseRequestStatusUpdated($approved, self::REVIEW_STATUS));
        });

        return $approved;
    }
}
