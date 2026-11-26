<?php

use App\Models\PurchaseRequest;
use App\Models\User;
use Database\Seeders\RolePermissionSeeder;
use Inertia\Testing\AssertableInertia as Assert;

test('guests are redirected to the login page', function () {
    $response = $this->get(route('dashboard'));
    $response->assertRedirect(route('login'));
});

test('authenticated users can visit the dashboard', function () {
    $user = User::factory()->create();
    $this->actingAs($user);

    $response = $this->get(route('dashboard'));
    $response->assertOk()->assertInertia(fn (Assert $page) => $page
        ->where('earmarkQueue', null)
        ->where('ceoQueue', null));
});

test('the Executive Officer sees the pending approval count and the oldest wait', function () {
    $this->seed(RolePermissionSeeder::class);
    $this->travelTo(now()->setDate(2026, 11, 19)->setTime(9, 0));
    PurchaseRequest::factory()->earmarked()->create(['status_updated_at' => now()->subDays(4)]);
    PurchaseRequest::factory()->earmarked()->archived()->create(['status_updated_at' => now()->subDays(20)]);
    PurchaseRequest::factory()->inBudgetReview()->create();

    $this->actingAs(tap(User::factory()->create())->assignRole('Executive Officer'))
        ->get(route('dashboard'))
        ->assertInertia(fn (Assert $page) => $page
            ->where('ceoQueue.pending', 1)
            ->where('ceoQueue.oldest_days', 4)
            ->where('earmarkQueue', null));
});

test('the Budget Office sees the pending earmark count and the oldest wait', function () {
    $this->seed(RolePermissionSeeder::class);
    $this->travelTo(now()->setDate(2026, 11, 19)->setTime(9, 0));
    PurchaseRequest::factory()->inBudgetReview()->create(['status_updated_at' => now()->subDays(6)]);
    PurchaseRequest::factory()->inBudgetReview()->create(['status_updated_at' => now()->subDay()]);
    PurchaseRequest::factory()->earmarked()->create();

    $this->actingAs(tap(User::factory()->create())->assignRole('Budget Office'))
        ->get(route('dashboard'))
        ->assertInertia(fn (Assert $page) => $page
            ->where('earmarkQueue.pending', 2)
            ->where('earmarkQueue.oldest_days', 6));
});
