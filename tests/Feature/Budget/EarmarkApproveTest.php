<?php

use App\Models\PurchaseRequest;
use App\Models\PurchaseRequestActivity;
use App\Models\User;
use App\Models\WorkflowApproval;
use App\Notifications\PurchaseRequestActionRequired;
use App\Notifications\PurchaseRequestStatusUpdated;
use Database\Seeders\RolePermissionSeeder;
use Illuminate\Support\Facades\Notification;
use Inertia\Testing\AssertableInertia as Assert;

beforeEach(function () {
    $this->seed(RolePermissionSeeder::class);
});

it('renders the review workspace with the request, items and options', function () {
    $purchaseRequest = earmarkPendingRequest();

    $this->actingAs(earmarkBudgetOfficer())
        ->get(route('budget.purchase-requests.edit', $purchaseRequest))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('budget/purchase-requests/workspace')
            ->where('mode', 'review')
            ->where('purchaseRequest.id', $purchaseRequest->id)
            ->where('purchaseRequest.estimated_total', '48200.00')
            ->where('form.approved_budget_total', '48200.00')
            ->has('options.fundClusters', 4)
            ->where('options.procurementTypes', ['Supplies and Materials', 'Equipment', 'Infrastructure', 'Services', 'Consulting Services'])
            ->where('can.approve', true)
            ->where('can.amend', false));
});

it('forbids the review workspace once the request has left budget review', function () {
    $purchaseRequest = PurchaseRequest::factory()->earmarked()->create();

    $this->actingAs(earmarkBudgetOfficer())
        ->get(route('budget.purchase-requests.edit', $purchaseRequest))
        ->assertForbidden();
});

it('approves the earmark, stores the values and forwards the request to the CEO', function () {
    Notification::fake();
    $this->travelTo(now()->setDate(2026, 11, 19));
    $officer = earmarkBudgetOfficer();
    $ceo = tap(User::factory()->create())->assignRole('Executive Officer');
    $purchaseRequest = earmarkPendingRequest();

    $this->actingAs($officer)
        ->put(route('budget.purchase-requests.update', $purchaseRequest), validApprovalPayload())
        ->assertRedirect(route('budget.purchase-requests.index'));

    $purchaseRequest->refresh();

    expect($purchaseRequest->status)->toBe('ceo_approval')
        ->and($purchaseRequest->earmark_id)->toBe('EM-1126-0001')
        ->and($purchaseRequest->earmark_date->toDateString())->toBe('2026-11-19')
        ->and($purchaseRequest->earmark_approved_by)->toBe($officer->id)
        ->and($purchaseRequest->estimated_total)->toBe('48200.00')
        ->and($purchaseRequest->funding_source)->toBe('Regular Agency Fund - General Fund (01)')
        ->and($purchaseRequest->procurement_type)->toBe('Supplies and Materials')
        ->and($purchaseRequest->current_step_notes)->toBe('For laboratory supplies of Chem 101')
        ->and($purchaseRequest->earmark_object_expenditures)->toBe([
            ['code' => '(5020301000)', 'description' => 'Office Supplies Expense', 'amount' => '30000.00'],
            ['code' => '(5020399000)', 'description' => 'Other Supplies Expenses', 'amount' => '18200.00'],
        ]);

    expect(WorkflowApproval::query()->where('purchase_request_id', $purchaseRequest->id)->where('step_name', 'ceo_initial_approval')->value('status'))
        ->toBe('pending');

    Notification::assertSentTo($ceo, PurchaseRequestActionRequired::class);
    Notification::assertSentTo($purchaseRequest->requester, PurchaseRequestStatusUpdated::class);
});

it('closes the pending earmarking step with the real decision time', function () {
    $officer = earmarkBudgetOfficer();
    $purchaseRequest = earmarkPendingRequest();
    $assignedAt = now()->subDays(4)->startOfSecond();
    $step = WorkflowApproval::factory()->create([
        'purchase_request_id' => $purchaseRequest->id,
        'step_name' => 'budget_office_earmarking',
        'step_order' => 2,
        'approver_id' => $officer->id,
        'status' => 'pending',
        'assigned_at' => $assignedAt,
        'decided_at' => null,
    ]);

    $this->actingAs($officer)
        ->put(route('budget.purchase-requests.update', $purchaseRequest), validApprovalPayload());

    $step->refresh();

    expect($step->status)->toBe('approved')
        ->and($step->approved_by)->toBe($officer->id)
        ->and($step->assigned_at->equalTo($assignedAt))->toBeTrue()
        ->and($step->decided_at)->not->toBeNull()
        ->and($step->remarks)->toBe('For laboratory supplies of Chem 101');
});

it('logs an earmark_approved activity with the approved values', function () {
    $purchaseRequest = earmarkPendingRequest();

    $this->actingAs(earmarkBudgetOfficer())
        ->put(route('budget.purchase-requests.update', $purchaseRequest), validApprovalPayload());

    $activity = PurchaseRequestActivity::query()
        ->where('purchase_request_id', $purchaseRequest->id)
        ->where('action', 'earmark_approved')
        ->sole();

    expect($activity->new_value)->toMatchArray([
        'earmark_id' => $purchaseRequest->fresh()->earmark_id,
        'estimated_total' => '48200.00',
        'fund_cluster_code' => '01',
        'legal_basis' => 'Section 86 of RA 9184',
    ]);
});

it('keeps an earmark number that was assigned earlier', function () {
    $purchaseRequest = earmarkPendingRequest(['earmark_id' => 'EM-1026-0007']);

    $this->actingAs(earmarkBudgetOfficer())
        ->put(route('budget.purchase-requests.update', $purchaseRequest), validApprovalPayload());

    expect($purchaseRequest->fresh()->earmark_id)->toBe('EM-1026-0007');
});

it('continues the monthly earmark sequence', function () {
    $this->travelTo(now()->setDate(2026, 11, 19));
    PurchaseRequest::factory()->earmarked()->create(['earmark_id' => 'EM-1126-0041']);
    $purchaseRequest = earmarkPendingRequest();

    $this->actingAs(earmarkBudgetOfficer())
        ->put(route('budget.purchase-requests.update', $purchaseRequest), validApprovalPayload());

    expect($purchaseRequest->fresh()->earmark_id)->toBe('EM-1126-0042');
});

it('rejects an approval with missing required fields', function () {
    $purchaseRequest = earmarkPendingRequest();

    $this->actingAs(earmarkBudgetOfficer())
        ->put(route('budget.purchase-requests.update', $purchaseRequest), [])
        ->assertSessionHasErrors([
            'approved_budget_total' => 'The approved budget total is required.',
            'fund_cluster_code' => 'Select a fund cluster.',
            'procurement_type' => 'Pick or type a procurement type.',
            'legal_basis' => 'The legal basis is required.',
            'earmark_programs_activities' => 'The programs, projects and activities are required.',
            'earmark_responsibility_center' => 'The responsibility center is required.',
            'earmark_date_to' => 'The earmark end date is required.',
            'remarks' => 'Remarks are required to forward to CEO for approval.',
        ]);

    expect($purchaseRequest->fresh()->status)->toBe('budget_office_review');
});

it('rejects whitespace-only remarks', function () {
    $this->actingAs(earmarkBudgetOfficer())
        ->put(route('budget.purchase-requests.update', earmarkPendingRequest()), validApprovalPayload(['remarks' => '   ']))
        ->assertSessionHasErrors(['remarks' => 'Remarks are required to forward to CEO for approval.']);
});

it('rejects an approved total that differs from the line total', function () {
    $this->actingAs(earmarkBudgetOfficer())
        ->put(route('budget.purchase-requests.update', earmarkPendingRequest()), validApprovalPayload(['approved_budget_total' => '49200.00']))
        ->assertSessionHasErrors(['approved_budget_total' => 'The approved total must equal the object of expenditures total (₱48,200.00).']);
});

it('accepts any positive approved total when no line has an amount', function () {
    $purchaseRequest = earmarkPendingRequest();

    $this->actingAs(earmarkBudgetOfficer())
        ->put(route('budget.purchase-requests.update', $purchaseRequest), validApprovalPayload([
            'approved_budget_total' => '12500.50',
            'earmark_object_expenditures' => [['code' => '(5020301000)', 'description' => 'Office Supplies Expense', 'amount' => null]],
        ]))
        ->assertSessionHasNoErrors();

    expect($purchaseRequest->fresh()->estimated_total)->toBe('12500.50');
});

it('stores a typed procurement type with its spacing cleaned up', function () {
    $purchaseRequest = earmarkPendingRequest();

    $this->actingAs(earmarkBudgetOfficer())
        ->put(route('budget.purchase-requests.update', $purchaseRequest), validApprovalPayload(['procurement_type' => '  Garden   tools ']))
        ->assertSessionHasNoErrors();

    expect($purchaseRequest->fresh()->procurement_type)->toBe('Garden tools');
});

it('rejects invalid approval values', function (array $overrides, string $field, string $message) {
    $this->actingAs(earmarkBudgetOfficer())
        ->put(route('budget.purchase-requests.update', earmarkPendingRequest()), validApprovalPayload($overrides))
        ->assertSessionHasErrors([$field => $message]);
})->with([
    'zero total' => [['approved_budget_total' => '0', 'earmark_object_expenditures' => []], 'approved_budget_total', 'The approved budget total must be greater than zero.'],
    'three decimal places' => [['earmark_object_expenditures' => [['code' => 'A', 'description' => 'B', 'amount' => '1.005']]], 'earmark_object_expenditures.0.amount', 'Line 1: amount can have at most 2 decimal places.'],
    'negative line amount' => [['earmark_object_expenditures' => [['code' => 'A', 'description' => 'B', 'amount' => '-5']]], 'earmark_object_expenditures.0.amount', 'Line 1: amount must be a number of 0 or more.'],
    'legal basis over 255' => [['legal_basis' => str_repeat('a', 256)], 'legal_basis', 'The legal basis may not be longer than 255 characters.'],
    'end date in the past' => [['earmark_date_to' => now()->subDay()->toDateString()], 'earmark_date_to', 'The earmark end date must be on or after the earmark date.'],
    'procurement type over 100' => [['procurement_type' => str_repeat('a', 101)], 'procurement_type', 'The procurement type may not be longer than 100 characters.'],
]);

it('redirects with a conflict message when the request was already deferred', function () {
    $other = earmarkBudgetOfficer();
    $purchaseRequest = earmarkPendingRequest();
    $purchaseRequest->update(['status' => 'rejected', 'rejected_by' => $other->id, 'rejected_at' => now()]);

    $this->actingAs(earmarkBudgetOfficer())
        ->put(route('budget.purchase-requests.update', $purchaseRequest), validApprovalPayload())
        ->assertRedirect(route('budget.purchase-requests.index'))
        ->assertInertiaFlash('toast.type', 'error')
        ->assertInertiaFlash('toast.message', "{$purchaseRequest->pr_number} was already deferred by {$other->name} on ".now()->format('j M Y g:i A').'.');

    expect($purchaseRequest->fresh()->earmark_id)->toBeNull()
        ->and(WorkflowApproval::query()->where('purchase_request_id', $purchaseRequest->id)->exists())->toBeFalse();
});

it('forbids approval by a user without the Budget Office role', function () {
    $user = tap(User::factory()->create())->assignRole('Supply Officer');

    $this->actingAs($user)
        ->put(route('budget.purchase-requests.update', earmarkPendingRequest()), validApprovalPayload())
        ->assertForbidden();
});
