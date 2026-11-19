<?php

use App\Models\Department;
use App\Models\PurchaseRequest;
use App\Models\PurchaseRequestActivity;
use App\Models\User;
use Database\Seeders\RolePermissionSeeder;
use Inertia\Testing\AssertableInertia as Assert;

beforeEach(function () {
    $this->seed(RolePermissionSeeder::class);
});

it('lists pending requests longest-waiting first with their age', function () {
    $this->travelTo(now()->setDate(2026, 11, 19)->setTime(9, 0));
    $recent = PurchaseRequest::factory()->inBudgetReview()->create(['status_updated_at' => now()->subDay()]);
    $oldest = PurchaseRequest::factory()->inBudgetReview()->create(['status_updated_at' => now()->subDays(9)]);
    PurchaseRequest::factory()->earmarked()->create();

    $this->actingAs(earmarkBudgetOfficer())
        ->get(route('budget.purchase-requests.index'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('budget/purchase-requests/index')
            ->where('tab', 'pending')
            ->where('counts.pending', 2)
            ->where('counts.earmarked', 1)
            ->where('earmarked', null)
            ->has('pending.data', 2)
            ->where('pending.data.0.id', $oldest->id)
            ->where('pending.data.0.age_days', 9)
            ->where('pending.data.0.is_overdue', true)
            ->where('pending.data.1.id', $recent->id)
            ->where('pending.data.1.is_overdue', false));
});

it('searches pending requests by requester name', function () {
    $match = PurchaseRequest::factory()->inBudgetReview()->create([
        'requester_id' => User::factory()->create(['name' => 'Juana Dela Cruz'])->id,
    ]);
    PurchaseRequest::factory()->inBudgetReview()->create();

    $this->actingAs(earmarkBudgetOfficer())
        ->get(route('budget.purchase-requests.index', ['search' => 'Dela Cruz']))
        ->assertInertia(fn (Assert $page) => $page
            ->has('pending.data', 1)
            ->where('pending.data.0.id', $match->id)
            ->where('filters.search', 'Dela Cruz'));
});

it('filters pending requests by department', function () {
    $department = Department::factory()->create();
    $match = PurchaseRequest::factory()->inBudgetReview()->create(['department_id' => $department->id]);
    PurchaseRequest::factory()->inBudgetReview()->create();

    $this->actingAs(earmarkBudgetOfficer())
        ->get(route('budget.purchase-requests.index', ['department' => $department->id]))
        ->assertInertia(fn (Assert $page) => $page
            ->has('pending.data', 1)
            ->where('pending.data.0.id', $match->id));
});

it('shows only active earmarks on the earmarked tab by default', function () {
    $active = PurchaseRequest::factory()->earmarked()->create();
    PurchaseRequest::factory()->earmarked()->create(['status' => 'rejected']);
    PurchaseRequest::factory()->earmarked()->create(['status' => 'cancelled']);
    PurchaseRequest::factory()->inBudgetReview()->create(['earmark_id' => 'EM-1126-0099']);

    $this->actingAs(earmarkBudgetOfficer())
        ->get(route('budget.purchase-requests.index', ['tab' => 'earmarked']))
        ->assertInertia(fn (Assert $page) => $page
            ->where('tab', 'earmarked')
            ->where('pending', null)
            ->where('filters.status', 'active')
            ->has('earmarked.data', 1)
            ->where('earmarked.data.0.id', $active->id));
});

it('filters earmarks by status', function (string $filter, array $expectedStatuses) {
    foreach (['ceo_approval', 'completed', 'rejected', 'cancelled'] as $status) {
        PurchaseRequest::factory()->earmarked()->create(['status' => $status]);
    }

    $this->actingAs(earmarkBudgetOfficer())
        ->get(route('budget.purchase-requests.index', ['tab' => 'earmarked', 'status' => $filter]))
        ->assertInertia(fn (Assert $page) => $page
            ->where('earmarked.data', fn ($rows) => collect($rows)->pluck('status')->sort()->values()->all() === $expectedStatuses));
})->with([
    'active' => ['active', ['ceo_approval', 'completed']],
    'completed' => ['completed', ['completed']],
    'deferred or cancelled' => ['closed', ['cancelled', 'rejected']],
    'all' => ['all', ['cancelled', 'ceo_approval', 'completed', 'rejected']],
]);

it('shows when an earmark was last amended', function () {
    $purchaseRequest = PurchaseRequest::factory()->earmarked()->create();
    $this->travelTo(now()->setDate(2026, 11, 20)->setTime(10, 0));
    PurchaseRequestActivity::query()->create([
        'purchase_request_id' => $purchaseRequest->id,
        'action' => 'earmark_amended',
        'description' => 'Earmark amended: 1 field(s) updated',
    ]);

    $this->actingAs(earmarkBudgetOfficer())
        ->get(route('budget.purchase-requests.index', ['tab' => 'earmarked']))
        ->assertInertia(fn (Assert $page) => $page
            ->where('earmarked.data.0.last_amended_at', fn ($value) => str_starts_with((string) $value, '2026-11-20')));
});

it('rejects an unknown tab', function () {
    $this->actingAs(earmarkBudgetOfficer())
        ->get(route('budget.purchase-requests.index', ['tab' => 'archived']))
        ->assertSessionHasErrors('tab');
});

it('forbids the queue to users outside the Budget Office', function () {
    $user = tap(User::factory()->create())->assignRole('Supply Officer');

    $this->actingAs($user)
        ->get(route('budget.purchase-requests.index'))
        ->assertForbidden();
});
