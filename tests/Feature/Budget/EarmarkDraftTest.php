<?php

use App\Models\PurchaseRequestActivity;
use Database\Seeders\RolePermissionSeeder;

beforeEach(function () {
    $this->seed(RolePermissionSeeder::class);
});

it('saves earmark working values without changing status, total or number', function () {
    $officer = earmarkBudgetOfficer();
    $purchaseRequest = earmarkPendingRequest();
    $activityCount = PurchaseRequestActivity::query()->count();

    $this->actingAs($officer)
        ->patch(route('budget.purchase-requests.draft', $purchaseRequest), [
            'approved_budget_total' => '999.00',
            'fund_cluster_code' => '07',
            'legal_basis' => 'Section 86 of RA 9184',
            'earmark_object_expenditures' => [['code' => '(5020301000)', 'description' => null, 'amount' => '100']],
            'remarks' => 'Draft remarks',
        ])
        ->assertRedirect()
        ->assertSessionHasNoErrors();

    $purchaseRequest->refresh();

    expect($purchaseRequest->status)->toBe('budget_office_review')
        ->and($purchaseRequest->earmark_id)->toBeNull()
        ->and($purchaseRequest->estimated_total)->toBe('48200.00')
        ->and($purchaseRequest->fund_cluster_code)->toBe('07')
        ->and($purchaseRequest->funding_source)->toBe('Trust Receipts (07)')
        ->and($purchaseRequest->current_step_notes)->toBe('Draft remarks')
        ->and($purchaseRequest->earmark_draft_saved_by)->toBe($officer->id)
        ->and($purchaseRequest->earmark_draft_saved_at)->not->toBeNull()
        ->and(PurchaseRequestActivity::query()->count())->toBe($activityCount);
});

it('clears the fund details when the fund cluster is cleared', function () {
    $purchaseRequest = earmarkPendingRequest(['fund_cluster_code' => '01', 'fund_details' => 'General Fund']);

    $this->actingAs(earmarkBudgetOfficer())
        ->patch(route('budget.purchase-requests.draft', $purchaseRequest), ['fund_cluster_code' => null, 'fund_details' => 'General Fund']);

    $purchaseRequest->refresh();

    expect($purchaseRequest->fund_details)->toBeNull()
        ->and($purchaseRequest->funding_source)->toBeNull();
});

it('redirects with a conflict message when the request has left review', function () {
    $purchaseRequest = earmarkPendingRequest();
    $purchaseRequest->update(['status' => 'ceo_approval']);

    $this->actingAs(earmarkBudgetOfficer())
        ->patch(route('budget.purchase-requests.draft', $purchaseRequest), ['legal_basis' => 'Late edit'])
        ->assertRedirect(route('budget.purchase-requests.index'))
        ->assertInertiaFlash('toast.type', 'error');

    expect($purchaseRequest->fresh()->legal_basis)->toBeNull();
});
