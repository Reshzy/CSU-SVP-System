<?php

namespace App\Actions\Earmark;

use App\Models\PurchaseRequest;
use App\Models\User;
use App\Models\WorkflowApproval;
use App\Notifications\PurchaseRequestStatusUpdated;
use App\Policies\EarmarkPolicy;
use App\Services\PurchaseRequestActivityLogger;
use App\Services\WorkflowRouter;
use App\Support\Earmark\EarmarkAttributes;
use App\Support\Earmark\EarmarkNumber;
use App\Support\Earmark\EarmarkSnapshot;
use App\Support\Earmark\EarmarkStateConflict;
use App\Support\Earmark\EarmarkSuggestions;
use Illuminate\Support\Facades\DB;

/**
 * Approves an earmark and forwards the purchase request to the CEO.
 */
class ApproveEarmark
{
    public const STEP_NAME = 'budget_office_earmarking';

    public function __construct(
        private EarmarkPolicy $policy,
        private WorkflowRouter $workflowRouter,
        private PurchaseRequestActivityLogger $activityLogger,
    ) {}

    /**
     * @param  array<string, mixed>  $input  Validated ApproveEarmarkRequest data
     *
     * @throws EarmarkStateConflict when the request left Budget Office review first
     */
    public function handle(PurchaseRequest $purchaseRequest, User $officer, array $input): PurchaseRequest
    {
        $approved = DB::transaction(function () use ($purchaseRequest, $officer, $input): PurchaseRequest {
            $locked = PurchaseRequest::query()->whereKey($purchaseRequest->id)->lockForUpdate()->firstOrFail();

            if (! $this->policy->approve($officer, $locked)) {
                throw new EarmarkStateConflict($locked);
            }

            $enteredReviewAt = $locked->status_updated_at;

            if (blank($locked->earmark_id)) {
                EarmarkNumber::assign($locked);
            }

            $locked->fill([
                ...EarmarkAttributes::fromInput($locked, $input),
                'earmark_date' => today(),
                'earmark_approved_at' => now(),
                'earmark_approved_by' => $officer->id,
                'earmark_draft_saved_at' => null,
                'earmark_draft_saved_by' => null,
                'status' => 'ceo_approval',
            ])->save();

            $this->closeEarmarkingStep($locked, $officer, $enteredReviewAt);

            $this->activityLogger->log(
                $locked,
                'earmark_approved',
                "Earmark {$locked->earmark_id} approved and forwarded to the CEO.",
                newValue: EarmarkSnapshot::of($locked),
            );

            return $locked;
        });

        DB::afterCommit(function () use ($approved): void {
            EarmarkSuggestions::forget();
            $this->workflowRouter->createPendingForRole($approved, 'ceo_initial_approval', 'Executive Officer');
            $approved->requester?->notify(new PurchaseRequestStatusUpdated($approved, EarmarkPolicy::REVIEW_STATUS));
        });

        return $approved;
    }

    /**
     * Record the real decision time on the pending step created when Supply activated the request.
     */
    private function closeEarmarkingStep(PurchaseRequest $purchaseRequest, User $officer, ?\DateTimeInterface $enteredReviewAt): void
    {
        $step = WorkflowApproval::query()->firstOrNew([
            'purchase_request_id' => $purchaseRequest->id,
            'step_name' => self::STEP_NAME,
        ]);

        $step->fill([
            'step_order' => $this->workflowRouter->getStepOrder()[self::STEP_NAME],
            'approver_id' => $step->approver_id ?? $officer->id,
            'approved_by' => $officer->id,
            'status' => 'approved',
            'remarks' => $purchaseRequest->current_step_notes,
            'assigned_at' => $step->assigned_at ?? $enteredReviewAt ?? now(),
            'decided_at' => now(),
        ])->save();
    }
}
