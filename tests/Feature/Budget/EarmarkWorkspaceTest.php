<?php

use App\Models\DepartmentBudget;
use App\Models\PurchaseRequest;
use App\Models\PurchaseRequestActivity;
use App\Models\PurchaseRequestItem;
use Database\Seeders\RolePermissionSeeder;
use Inertia\Testing\AssertableInertia as Assert;

beforeEach(function () {
    $this->seed(RolePermissionSeeder::class);
});

it('defers the rail data and shows the next earmark number in review mode', function () {
    $this->travelTo(now()->setDate(2026, 11, 19));
    PurchaseRequest::factory()->earmarked()->create(['earmark_id' => 'EM-1126-0007']);
    $purchaseRequest = earmarkPendingRequest();
    PurchaseRequestActivity::query()->create([
        'purchase_request_id' => $purchaseRequest->id,
        'action' => 'status_changed',
        'description' => 'Activated by Supply',
    ]);

    $this->actingAs(earmarkBudgetOfficer())
        ->get(route('budget.purchase-requests.edit', $purchaseRequest))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('budget/purchase-requests/workspace')
            ->where('options.nextEarmarkNumber', 'EM-1126-0008')
            ->missing('suggestions')
            ->missing('departmentBudget')
            ->missing('activities')
            ->loadDeferredProps(fn (Assert $reload) => $reload
                ->has('suggestions.codes')
                ->has('departmentBudget')
                ->where('activities.0.description', 'Activated by Supply')));
});

it('does not offer a next earmark number in amend mode', function () {
    $this->actingAs(earmarkBudgetOfficer())
        ->get(route('budget.purchase-requests.amend', PurchaseRequest::factory()->earmarked()->create()))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->where('mode', 'amend')
            ->where('options.nextEarmarkNumber', null));
});

it('suggests earmark values from earlier earmarks, most used first', function () {
    PurchaseRequest::factory()->earmarked()->create([
        'legal_basis' => 'Section 53.9 of RA 9184',
        'fund_cluster_code' => '05',
        'fund_details' => 'Income Fund',
        'earmark_object_expenditures' => [
            ['code' => '(5020399000)', 'description' => 'Other Supplies', 'amount' => '200.00'],
        ],
    ]);
    PurchaseRequest::factory()->earmarked()->create([
        'earmark_object_expenditures' => [
            ['code' => '(5020301000)', 'description' => 'Office Supplies (old wording)', 'amount' => '100.00'],
        ],
    ]);
    PurchaseRequest::factory()->earmarked()->create([
        'earmark_object_expenditures' => [
            ['code' => '(5020301000)', 'description' => 'Office Supplies Expense', 'amount' => '500.00'],
        ],
    ]);
    $purchaseRequest = earmarkPendingRequest([
        'legal_basis' => 'Not yet earmarked',
        'earmark_object_expenditures' => [['code' => '(9999999999)', 'description' => 'Draft only', 'amount' => '1.00']],
    ]);

    $this->actingAs(earmarkBudgetOfficer())
        ->get(route('budget.purchase-requests.edit', $purchaseRequest))
        ->assertInertia(fn (Assert $page) => $page->loadDeferredProps(fn (Assert $reload) => $reload
            ->where('suggestions.codes', [
                ['code' => '(5020301000)', 'description' => 'Office Supplies Expense', 'uses' => 2],
                ['code' => '(5020399000)', 'description' => 'Other Supplies', 'uses' => 1],
            ])
            ->where('suggestions.legalBases', ['Section 86 of RA 9184', 'Section 53.9 of RA 9184'])
            ->where('suggestions.responsibilityCenters', ['CICS'])
            ->where('suggestions.fundDetails.05', ['Income Fund'])
            ->where('suggestions.fundDetails.01', [])));
});

it('refreshes the suggestions after an earmark is approved', function () {
    $officer = earmarkBudgetOfficer();
    $reviewed = earmarkPendingRequest();
    $this->actingAs($officer)->get(route('budget.purchase-requests.edit', $reviewed))
        ->assertInertia(fn (Assert $page) => $page->loadDeferredProps(fn (Assert $reload) => $reload
            ->where('suggestions.codes', [])));

    $this->put(route('budget.purchase-requests.update', $reviewed), validApprovalPayload())->assertRedirect();

    $this->get(route('budget.purchase-requests.edit', PurchaseRequest::factory()->inBudgetReview()->create()))
        ->assertInertia(fn (Assert $page) => $page->loadDeferredProps(fn (Assert $reload) => $reload
            ->has('suggestions.codes', 2)
            ->where('suggestions.codes.0.code', '(5020301000)')));
});

it('summarises the department budget for the year the request was created', function () {
    $purchaseRequest = earmarkPendingRequest(['created_at' => now()->setDate(2026, 3, 1)]);
    PurchaseRequestItem::factory()->for($purchaseRequest)->create(['quantity_requested' => 2, 'estimated_unit_cost' => 24100]);
    DepartmentBudget::getOrCreateForDepartment($purchaseRequest->department_id, 2026)->update([
        'allocated_budget' => 1_200_000,
        'utilized_budget' => 782_300,
        'reserved_budget' => 48_200,
    ]);

    $this->actingAs(earmarkBudgetOfficer())
        ->get(route('budget.purchase-requests.edit', $purchaseRequest))
        ->assertInertia(fn (Assert $page) => $page->loadDeferredProps(fn (Assert $reload) => $reload
            ->where('departmentBudget', [
                'fiscal_year' => 2026,
                'exists' => true,
                'allocated' => '1200000.00',
                'utilized' => '782300.00',
                'reserved' => '48200.00',
                'committed' => '830500.00',
                'available' => '369500.00',
                'utilization_percent' => 69.2,
                'this_pr_reserved_amount' => '48200.00',
            ])));
});

it('reports no allocation when the department has none for that fiscal year', function () {
    $purchaseRequest = earmarkPendingRequest(['created_at' => now()->setDate(2025, 6, 1)]);
    DepartmentBudget::getOrCreateForDepartment($purchaseRequest->department_id, 2025);
    DepartmentBudget::factory()->create(['department_id' => $purchaseRequest->department_id, 'fiscal_year' => 2026]);

    $this->actingAs(earmarkBudgetOfficer())
        ->get(route('budget.purchase-requests.edit', $purchaseRequest))
        ->assertInertia(fn (Assert $page) => $page->loadDeferredProps(fn (Assert $reload) => $reload
            ->where('departmentBudget.fiscal_year', 2025)
            ->where('departmentBudget.exists', false)
            ->where('departmentBudget.available', '0.00')
            ->where('departmentBudget.utilization_percent', 0)));
});
