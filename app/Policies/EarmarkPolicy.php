<?php

namespace App\Policies;

use App\Models\PurchaseRequest;
use App\Models\User;

/**
 * Earmark abilities for the Budget Office.
 *
 * Called directly rather than through Gate, because Gate::before grants System Admin and the
 * Executive Officer every ability and would bypass these status rules.
 */
class EarmarkPolicy
{
    public const REVIEW_STATUS = 'budget_office_review';

    /**
     * Statuses whose earmark is closed and can no longer be amended.
     *
     * @var list<string>
     */
    public const CLOSED_STATUSES = ['rejected', 'cancelled'];

    public function review(User $user, PurchaseRequest $purchaseRequest): bool
    {
        return $this->isBudgetOfficer($user) && $purchaseRequest->status === self::REVIEW_STATUS;
    }

    public function approve(User $user, PurchaseRequest $purchaseRequest): bool
    {
        return $this->review($user, $purchaseRequest);
    }

    public function defer(User $user, PurchaseRequest $purchaseRequest): bool
    {
        return $this->review($user, $purchaseRequest);
    }

    public function saveDraft(User $user, PurchaseRequest $purchaseRequest): bool
    {
        return $this->review($user, $purchaseRequest);
    }

    /**
     * Whether the amend workspace can be opened (read-only for closed earmarks).
     */
    public function viewAmendment(User $user, PurchaseRequest $purchaseRequest): bool
    {
        return $this->isBudgetOfficer($user)
            && filled($purchaseRequest->earmark_id)
            && $purchaseRequest->status !== self::REVIEW_STATUS;
    }

    public function amend(User $user, PurchaseRequest $purchaseRequest): bool
    {
        return $this->viewAmendment($user, $purchaseRequest)
            && ! in_array($purchaseRequest->status, self::CLOSED_STATUSES, true);
    }

    /**
     * The approved earmark document; drafts during review use the draft export instead.
     */
    public function export(User $user, PurchaseRequest $purchaseRequest): bool
    {
        return $this->isBudgetOfficer($user) && filled($purchaseRequest->earmark_id);
    }

    /**
     * @return array{approve: bool, defer: bool, saveDraft: bool, amend: bool, export: bool}
     */
    public function abilities(User $user, PurchaseRequest $purchaseRequest): array
    {
        return [
            'approve' => $this->approve($user, $purchaseRequest),
            'defer' => $this->defer($user, $purchaseRequest),
            'saveDraft' => $this->saveDraft($user, $purchaseRequest),
            'amend' => $this->amend($user, $purchaseRequest),
            'export' => $this->export($user, $purchaseRequest),
        ];
    }

    private function isBudgetOfficer(User $user): bool
    {
        return $user->hasRole('Budget Office');
    }
}
