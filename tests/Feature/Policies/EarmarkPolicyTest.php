<?php

use App\Models\PurchaseRequest;
use App\Models\User;
use App\Policies\EarmarkPolicy;
use Database\Seeders\RolePermissionSeeder;

beforeEach(function () {
    $this->seed(RolePermissionSeeder::class);
});

test('grants Budget Office abilities by request status and earmark', function (string $status, bool $hasEarmark, array $expected) {
    $purchaseRequest = PurchaseRequest::factory()->make([
        'status' => $status,
        'earmark_id' => $hasEarmark ? 'EM-1126-0001' : null,
    ]);

    expect((new EarmarkPolicy)->abilities(earmarkBudgetOfficer(), $purchaseRequest))->toBe($expected);
})->with([
    'in review' => ['budget_office_review', false, ['approve' => true, 'defer' => true, 'saveDraft' => true, 'amend' => false, 'export' => false]],
    'in review with an earmark number' => ['budget_office_review', true, ['approve' => true, 'defer' => true, 'saveDraft' => true, 'amend' => false, 'export' => true]],
    'with the CEO' => ['ceo_approval', true, ['approve' => false, 'defer' => false, 'saveDraft' => false, 'amend' => true, 'export' => true]],
    'completed' => ['completed', true, ['approve' => false, 'defer' => false, 'saveDraft' => false, 'amend' => true, 'export' => true]],
    'deferred' => ['rejected', true, ['approve' => false, 'defer' => false, 'saveDraft' => false, 'amend' => false, 'export' => true]],
    'cancelled' => ['cancelled', true, ['approve' => false, 'defer' => false, 'saveDraft' => false, 'amend' => false, 'export' => true]],
    'with the CEO without an earmark' => ['ceo_approval', false, ['approve' => false, 'defer' => false, 'saveDraft' => false, 'amend' => false, 'export' => false]],
]);

test('grants nothing to users outside the Budget Office, including the Executive Officer', function (string $role) {
    $user = tap(User::factory()->create())->assignRole($role);
    $purchaseRequest = PurchaseRequest::factory()->make(['status' => 'budget_office_review', 'earmark_id' => 'EM-1126-0001']);

    expect(array_filter((new EarmarkPolicy)->abilities($user, $purchaseRequest)))->toBe([]);
})->with(['Executive Officer', 'System Admin', 'Supply Officer']);

test('allows viewing a closed earmark read-only', function () {
    $purchaseRequest = PurchaseRequest::factory()->make(['status' => 'rejected', 'earmark_id' => 'EM-1126-0001']);

    expect((new EarmarkPolicy)->viewAmendment(earmarkBudgetOfficer(), $purchaseRequest))->toBeTrue();
});
