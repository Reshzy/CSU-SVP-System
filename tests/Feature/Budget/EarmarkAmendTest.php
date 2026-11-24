<?php

use App\Models\PurchaseRequest;
use App\Models\PurchaseRequestActivity;
use Database\Seeders\RolePermissionSeeder;
use Inertia\Testing\AssertableInertia as Assert;

beforeEach(function () {
    $this->seed(RolePermissionSeeder::class);
});

/**
 * @return array<string, mixed>
 */
function amendmentPayload(PurchaseRequest $purchaseRequest, array $overrides = []): array
{
    return [
        'fund_cluster_code' => $purchaseRequest->fund_cluster_code,
        'fund_details' => $purchaseRequest->fund_details,
        'legal_basis' => $purchaseRequest->legal_basis,
        'earmark_programs_activities' => $purchaseRequest->earmark_programs_activities,
        'earmark_responsibility_center' => $purchaseRequest->earmark_responsibility_center,
        'earmark_date_to' => $purchaseRequest->earmark_date_to->toDateString(),
        'earmark_object_expenditures' => $purchaseRequest->earmark_object_expenditures,
        'remarks' => $purchaseRequest->current_step_notes,
        'amendment_reason' => 'Price adjusted after canvass',
        ...$overrides,
    ];
}

it('renders the amend workspace with the amendment history', function () {
    $purchaseRequest = PurchaseRequest::factory()->earmarked()->create();
    PurchaseRequestActivity::query()->create([
        'purchase_request_id' => $purchaseRequest->id,
        'action' => 'earmark_amended',
        'description' => 'Earmark amended: 1 field(s) updated',
        'old_value' => ['legal_basis' => 'Old'],
        'new_value' => ['legal_basis' => 'New', 'amendment_reason' => 'Typo'],
    ]);

    $this->actingAs(earmarkBudgetOfficer())
        ->get(route('budget.purchase-requests.amend', $purchaseRequest))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('budget/purchase-requests/workspace')
            ->where('mode', 'amend')
            ->where('can.amend', true)
            ->where('can.approve', false)
            ->has('amendments.data', 1));
});

it('returns 404 for the amend workspace when the request has no earmark', function () {
    $this->actingAs(earmarkBudgetOfficer())
        ->get(route('budget.purchase-requests.amend', earmarkPendingRequest()))
        ->assertNotFound();
});

it('amends changed fields without moving the workflow and logs old and new values', function () {
    $purchaseRequest = PurchaseRequest::factory()->earmarked()->create();

    $this->actingAs(earmarkBudgetOfficer())
        ->patch(route('budget.purchase-requests.amend-earmark', $purchaseRequest), amendmentPayload($purchaseRequest, [
            'legal_basis' => 'Section 53.9 of the IRR of RA 9184',
            'fund_cluster_code' => '05',
        ]))
        ->assertRedirect()
        ->assertInertiaFlash('toast.message', 'Earmark amended successfully. 3 field(s) updated.');

    $purchaseRequest->refresh();

    expect($purchaseRequest->status)->toBe('ceo_approval')
        ->and($purchaseRequest->legal_basis)->toBe('Section 53.9 of the IRR of RA 9184')
        ->and($purchaseRequest->funding_source)->toBe('Off-Budgetary Funds (05)')
        ->and($purchaseRequest->current_step_notes)->toBe('For office supplies');

    $activity = PurchaseRequestActivity::query()
        ->where('purchase_request_id', $purchaseRequest->id)
        ->where('action', 'earmark_amended')
        ->sole();

    expect($activity->description)->toBe('Earmark amended: 3 field(s) updated')
        ->and($activity->old_value)->toBe([
            'fund_cluster_code' => '01',
            'funding_source' => 'Regular Agency Fund (01)',
            'legal_basis' => 'Section 86 of RA 9184',
        ])
        ->and($activity->new_value)->toBe([
            'fund_cluster_code' => '05',
            'funding_source' => 'Off-Budgetary Funds (05)',
            'legal_basis' => 'Section 53.9 of the IRR of RA 9184',
            'amendment_reason' => 'Price adjusted after canvass',
        ]);
});

it('re-syncs the approved total from changed line amounts and logs it', function () {
    $purchaseRequest = PurchaseRequest::factory()->earmarked()->create();

    $this->actingAs(earmarkBudgetOfficer())
        ->patch(route('budget.purchase-requests.amend-earmark', $purchaseRequest), amendmentPayload($purchaseRequest, [
            'earmark_object_expenditures' => [
                ['code' => '(5020301000)', 'description' => 'Office Supplies Expense', 'amount' => '450.25'],
                ['code' => '(5020399000)', 'description' => 'Other Supplies Expenses', 'amount' => '100'],
            ],
        ]));

    $purchaseRequest->refresh();

    expect($purchaseRequest->estimated_total)->toBe('550.25');

    $activity = PurchaseRequestActivity::query()->where('purchase_request_id', $purchaseRequest->id)->where('action', 'earmark_amended')->sole();

    expect($activity->old_value['estimated_total'])->toBe('500.00')
        ->and($activity->new_value['estimated_total'])->toBe('550.25');
});

it('keeps the approved total when the amended lines have no amounts', function () {
    $purchaseRequest = PurchaseRequest::factory()->earmarked()->create();

    $this->actingAs(earmarkBudgetOfficer())
        ->patch(route('budget.purchase-requests.amend-earmark', $purchaseRequest), amendmentPayload($purchaseRequest, [
            'earmark_object_expenditures' => [['code' => '(5020301000)', 'description' => 'Office Supplies Expense', 'amount' => null]],
        ]));

    expect($purchaseRequest->fresh()->estimated_total)->toBe('500.00');
});

it('reports no changes when the submitted values match the earmark', function () {
    $purchaseRequest = PurchaseRequest::factory()->earmarked()->create();

    $this->actingAs(earmarkBudgetOfficer())
        ->patch(route('budget.purchase-requests.amend-earmark', $purchaseRequest), amendmentPayload($purchaseRequest))
        ->assertInertiaFlash('toast.message', 'No changes detected.');

    expect(PurchaseRequestActivity::query()->where('action', 'earmark_amended')->exists())->toBeFalse();
});

it('requires a reason for the amendment', function () {
    $purchaseRequest = PurchaseRequest::factory()->earmarked()->create();

    $this->actingAs(earmarkBudgetOfficer())
        ->patch(route('budget.purchase-requests.amend-earmark', $purchaseRequest), amendmentPayload($purchaseRequest, ['amendment_reason' => '']))
        ->assertSessionHasErrors(['amendment_reason' => 'Give a reason for this amendment.']);
});

it('rejects an end date before the earmark date', function () {
    $purchaseRequest = PurchaseRequest::factory()->earmarked()->create(['earmark_date' => '2026-11-10']);

    $this->actingAs(earmarkBudgetOfficer())
        ->patch(route('budget.purchase-requests.amend-earmark', $purchaseRequest), amendmentPayload($purchaseRequest, ['earmark_date_to' => '2026-11-09']))
        ->assertSessionHasErrors(['earmark_date_to' => 'The earmark end date must be on or after the earmark date.']);
});

it('lets a legacy earmark without a stored date keep its past end date', function () {
    $purchaseRequest = PurchaseRequest::factory()->earmarked()->create([
        'earmark_date' => null,
        'earmark_approved_at' => null,
        'earmark_date_to' => today()->subMonth()->toDateString(),
    ]);
    $payload = amendmentPayload($purchaseRequest, ['legal_basis' => 'Changed']);

    $this->actingAs(earmarkBudgetOfficer())
        ->patch(route('budget.purchase-requests.amend-earmark', $purchaseRequest), $payload)
        ->assertSessionHasNoErrors();

    $this->actingAs(earmarkBudgetOfficer())
        ->patch(route('budget.purchase-requests.amend-earmark', $purchaseRequest), [
            ...$payload,
            'earmark_date_to' => today()->subMonth()->subDay()->toDateString(),
        ])
        ->assertSessionHasErrors(['earmark_date_to' => 'The earmark end date must be on or after the earmark date.']);
});

it('forbids amending an earmark whose request is closed or still in review', function (string $status) {
    $purchaseRequest = PurchaseRequest::factory()->earmarked()->create(['status' => $status]);

    $this->actingAs(earmarkBudgetOfficer())
        ->patch(route('budget.purchase-requests.amend-earmark', $purchaseRequest), amendmentPayload($purchaseRequest, ['legal_basis' => 'Changed']))
        ->assertForbidden();

    expect($purchaseRequest->fresh()->legal_basis)->toBe('Section 86 of RA 9184');
})->with(['deferred' => 'rejected', 'cancelled' => 'cancelled', 'in review' => 'budget_office_review']);

it('allows amending while the request is with the CEO or BAC', function (string $status) {
    $purchaseRequest = PurchaseRequest::factory()->earmarked()->create(['status' => $status]);

    $this->actingAs(earmarkBudgetOfficer())
        ->patch(route('budget.purchase-requests.amend-earmark', $purchaseRequest), amendmentPayload($purchaseRequest, ['legal_basis' => 'Changed']))
        ->assertSessionHasNoErrors();

    expect($purchaseRequest->fresh()->legal_basis)->toBe('Changed')
        ->and($purchaseRequest->fresh()->status)->toBe($status);
})->with(['ceo_approval', 'bac_evaluation', 'completed']);

it('returns 404 when amending a request without an earmark', function () {
    $purchaseRequest = PurchaseRequest::factory()->withStatus('ceo_approval')->create();

    $this->actingAs(earmarkBudgetOfficer())
        ->patch(route('budget.purchase-requests.amend-earmark', $purchaseRequest), ['amendment_reason' => 'Fix the legal basis'])
        ->assertNotFound();
});
