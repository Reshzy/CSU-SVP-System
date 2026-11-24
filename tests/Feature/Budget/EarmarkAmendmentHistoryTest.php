<?php

use App\Models\PurchaseRequest;
use App\Models\PurchaseRequestActivity;
use Database\Seeders\RolePermissionSeeder;
use Inertia\Testing\AssertableInertia as Assert;

beforeEach(function () {
    $this->seed(RolePermissionSeeder::class);
});

it('shows a saved amendment as labelled before and after changes', function () {
    $officer = earmarkBudgetOfficer();
    $purchaseRequest = PurchaseRequest::factory()->earmarked()->create();

    $this->actingAs($officer)
        ->patch(route('budget.purchase-requests.amend-earmark', $purchaseRequest), [
            'fund_cluster_code' => '01',
            'fund_details' => null,
            'legal_basis' => 'Section 53.9 of the IRR of RA 9184',
            'earmark_programs_activities' => 'Instruction',
            'earmark_responsibility_center' => 'CICS',
            'earmark_date_to' => $purchaseRequest->earmark_date_to->toDateString(),
            'earmark_object_expenditures' => [
                ['code' => '(5020301000)', 'description' => 'Office Supplies Expense', 'amount' => '400'],
                ['code' => '(5020399000)', 'description' => 'Other Supplies Expenses', 'amount' => '150.50'],
            ],
            'remarks' => 'For office supplies',
            'amendment_reason' => 'Price adjusted after canvass',
        ])
        ->assertSessionHasNoErrors();

    $this->actingAs($officer)
        ->get(route('budget.purchase-requests.amend', $purchaseRequest))
        ->assertInertia(fn (Assert $page) => $page
            ->has('amendments.data', 1)
            ->where('amendments.data.0.user', $officer->name)
            ->where('amendments.data.0.reason', 'Price adjusted after canvass')
            ->where('amendments.data.0.changes', [
                [
                    'field' => 'legal_basis',
                    'label' => 'Legal basis',
                    'type' => 'scalar',
                    'old' => 'Section 86 of RA 9184',
                    'new' => 'Section 53.9 of the IRR of RA 9184',
                ],
                [
                    'field' => 'earmark_object_expenditures',
                    'label' => 'Object of expenditures',
                    'type' => 'lines',
                    'old' => [
                        ['code' => '(5020301000)', 'description' => 'Office Supplies Expense', 'amount' => '500.00'],
                    ],
                    'new' => [
                        ['code' => '(5020301000)', 'description' => 'Office Supplies Expense', 'amount' => '400.00'],
                        ['code' => '(5020399000)', 'description' => 'Other Supplies Expenses', 'amount' => '150.50'],
                    ],
                ],
                [
                    'field' => 'estimated_total',
                    'label' => 'Approved total',
                    'type' => 'scalar',
                    'old' => '500.00',
                    'new' => '550.50',
                ],
            ]));
});

it('reads amendments logged before the structured format without failing', function () {
    $purchaseRequest = PurchaseRequest::factory()->earmarked()->create();
    PurchaseRequestActivity::query()->create([
        'purchase_request_id' => $purchaseRequest->id,
        'action' => 'earmark_amended',
        'description' => 'Earmark fields amended without workflow change.',
        'old_value' => null,
        'new_value' => ['legal_basis' => 'Amended basis', 'unknown_key' => 'ignored'],
    ]);

    $this->actingAs(earmarkBudgetOfficer())
        ->get(route('budget.purchase-requests.amend', $purchaseRequest))
        ->assertInertia(fn (Assert $page) => $page
            ->where('amendments.data.0.reason', null)
            ->where('amendments.data.0.changes', [
                ['field' => 'legal_basis', 'label' => 'Legal basis', 'type' => 'scalar', 'old' => null, 'new' => 'Amended basis'],
            ]));
});

it('pages the amendment history ten at a time, newest first', function () {
    $purchaseRequest = PurchaseRequest::factory()->earmarked()->create();

    foreach (range(1, 11) as $number) {
        PurchaseRequestActivity::query()->create([
            'purchase_request_id' => $purchaseRequest->id,
            'action' => 'earmark_amended',
            'old_value' => ['legal_basis' => 'Basis '.($number - 1)],
            'new_value' => ['legal_basis' => 'Basis '.$number, 'amendment_reason' => "Amendment {$number}"],
        ]);
    }

    $this->actingAs(earmarkBudgetOfficer())
        ->get(route('budget.purchase-requests.amend', [$purchaseRequest, 'amendments_page' => 2]))
        ->assertInertia(fn (Assert $page) => $page
            ->where('amendments.total', 11)
            ->where('amendments.current_page', 2)
            ->has('amendments.data', 1)
            ->where('amendments.data.0.reason', 'Amendment 1'));
});
