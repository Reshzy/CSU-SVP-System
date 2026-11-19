<?php

use App\Models\DepartmentBudget;
use App\Models\PurchaseRequestActivity;
use App\Models\PurchaseRequestItem;
use App\Models\WorkflowApproval;
use App\Notifications\PurchaseRequestStatusUpdated;
use Database\Seeders\RolePermissionSeeder;
use Illuminate\Support\Facades\Notification;

beforeEach(function () {
    $this->seed(RolePermissionSeeder::class);
});

it('defers the request, records the reason and notifies the requester', function () {
    Notification::fake();
    $officer = earmarkBudgetOfficer();
    $purchaseRequest = earmarkPendingRequest();

    $this->actingAs($officer)
        ->post(route('budget.purchase-requests.reject', $purchaseRequest), [
            'rejection_reason' => '  Insufficient justification  ',
            'remarks' => 'Resubmit with a canvass',
        ])
        ->assertRedirect(route('budget.purchase-requests.index'))
        ->assertInertiaFlash('toast.message', "{$purchaseRequest->pr_number} deferred. The requester was notified.");

    $purchaseRequest->refresh();

    expect($purchaseRequest->status)->toBe('rejected')
        ->and($purchaseRequest->rejection_reason)->toBe('Insufficient justification')
        ->and($purchaseRequest->rejected_by)->toBe($officer->id)
        ->and($purchaseRequest->current_step_notes)->toBe('Resubmit with a canvass')
        ->and($purchaseRequest->earmark_id)->toBeNull();

    expect(WorkflowApproval::query()
        ->where('purchase_request_id', $purchaseRequest->id)
        ->where('step_name', 'budget_office_earmarking')
        ->value('status'))->toBe('rejected');

    expect(PurchaseRequestActivity::query()
        ->where('purchase_request_id', $purchaseRequest->id)
        ->where('action', 'rejected')
        ->exists())->toBeTrue();

    Notification::assertSentTo($purchaseRequest->requester, PurchaseRequestStatusUpdated::class);
});

it('releases the department budget reservation', function () {
    $purchaseRequest = earmarkPendingRequest();
    PurchaseRequestItem::factory()->create([
        'purchase_request_id' => $purchaseRequest->id,
        'quantity_requested' => 2,
        'estimated_unit_cost' => 1000,
    ]);
    $budget = DepartmentBudget::getOrCreateForDepartment($purchaseRequest->department_id, (int) $purchaseRequest->created_at->year);
    $budget->update(['allocated_budget' => 10000, 'reserved_budget' => 2000]);

    $this->actingAs(earmarkBudgetOfficer())
        ->post(route('budget.purchase-requests.reject', $purchaseRequest), ['rejection_reason' => 'Not in the approved PPMP']);

    expect($budget->fresh()->reserved_budget)->toBe('0.00');
});

it('rejects a deferral reason shorter than 10 characters', function () {
    $purchaseRequest = earmarkPendingRequest();

    $this->actingAs(earmarkBudgetOfficer())
        ->post(route('budget.purchase-requests.reject', $purchaseRequest), ['rejection_reason' => ' too short '])
        ->assertSessionHasErrors(['rejection_reason' => 'The reason for deferral must be at least 10 characters.']);

    expect($purchaseRequest->fresh()->status)->toBe('budget_office_review');
});

it('redirects with a conflict message when the request was already approved', function () {
    $purchaseRequest = earmarkPendingRequest();
    $purchaseRequest->update(['status' => 'ceo_approval']);

    $this->actingAs(earmarkBudgetOfficer())
        ->post(route('budget.purchase-requests.reject', $purchaseRequest), ['rejection_reason' => 'Insufficient justification'])
        ->assertRedirect(route('budget.purchase-requests.index'))
        ->assertInertiaFlash('toast.type', 'error');

    expect($purchaseRequest->fresh()->status)->toBe('ceo_approval');
});
