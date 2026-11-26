<?php

use App\Models\Department;
use App\Models\Document;
use App\Models\PurchaseRequest;
use App\Models\PurchaseRequestActivity;
use App\Models\PurchaseRequestItem;
use App\Models\User;
use App\Models\WorkflowApproval;
use Database\Seeders\RolePermissionSeeder;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;

beforeEach(function () {
    $this->seed(RolePermissionSeeder::class);
    $this->travelTo(now()->setDate(2026, 11, 19)->setTime(9, 0));
    $this->ceo = tap(User::factory()->create(['name' => 'Elena Ramos']))->assignRole('Executive Officer');
});

/**
 * The CEO's workflow step for a request, as Budget approval and the CEO decision leave it.
 */
function ceoStep(PurchaseRequest $purchaseRequest, User $ceo, string $status = 'pending', array $attributes = []): WorkflowApproval
{
    return WorkflowApproval::factory()->create([
        'purchase_request_id' => $purchaseRequest->id,
        'step_name' => 'ceo_initial_approval',
        'step_order' => 3,
        'approver_id' => $ceo->id,
        'approved_by' => $status === 'pending' ? null : $ceo->id,
        'status' => $status,
        'assigned_at' => now()->subDays(3),
        'decided_at' => $status === 'pending' ? null : now(),
        ...$attributes,
    ]);
}

it('lists requests waiting for the CEO longest-waiting first with their age', function () {
    $recent = PurchaseRequest::factory()->earmarked()->create(['status_updated_at' => now()->subDay()]);
    $oldest = PurchaseRequest::factory()->earmarked()->create(['status_updated_at' => now()->subDays(9)]);
    PurchaseRequest::factory()->earmarked()->archived()->create();
    PurchaseRequest::factory()->inBudgetReview()->create();

    $this->actingAs($this->ceo)
        ->get(route('ceo.purchase-requests.index'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('ceo/purchase-requests/index')
            ->where('tab', 'pending')
            ->where('counts.pending', 2)
            ->where('counts.decided', 0)
            ->where('decided', null)
            ->has('pending.data', 2)
            ->where('pending.data.0.id', $oldest->id)
            ->where('pending.data.0.age_days', 9)
            ->where('pending.data.0.is_overdue', true)
            ->where('pending.data.0.earmark_id', $oldest->earmark_id)
            ->where('pending.data.0.estimated_total', '500.00')
            ->where('pending.data.1.id', $recent->id)
            ->where('pending.data.1.is_overdue', false));
});

it('searches waiting requests by earmark number and filters them by department', function () {
    $department = Department::factory()->create();
    $match = PurchaseRequest::factory()->earmarked()->create(['earmark_id' => 'EM-1126-0042', 'department_id' => $department->id]);
    PurchaseRequest::factory()->earmarked()->create();

    $this->actingAs($this->ceo)
        ->get(route('ceo.purchase-requests.index', ['search' => '0042']))
        ->assertInertia(fn (Assert $page) => $page
            ->has('pending.data', 1)
            ->where('pending.data.0.id', $match->id)
            ->where('filters.search', '0042'));

    $this->actingAs($this->ceo)
        ->get(route('ceo.purchase-requests.index', ['department' => $department->id]))
        ->assertInertia(fn (Assert $page) => $page
            ->has('pending.data', 1)
            ->where('pending.data.0.id', $match->id));
});

it('lists the CEO decisions newest first and filters them by outcome', function () {
    $approved = PurchaseRequest::factory()->earmarked()->create(['status' => 'bac_evaluation', 'resolution_number' => 'RES-1126-0001']);
    ceoStep($approved, $this->ceo, 'approved', ['decided_at' => now()->subDays(2)]);
    $deferred = PurchaseRequest::factory()->earmarked()->create(['status' => 'rejected']);
    ceoStep($deferred, $this->ceo, 'rejected', ['decided_at' => now()->subDay()]);
    ceoStep(PurchaseRequest::factory()->earmarked()->create(), $this->ceo);

    $this->actingAs($this->ceo)
        ->get(route('ceo.purchase-requests.index', ['tab' => 'decided']))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->where('tab', 'decided')
            ->where('pending', null)
            ->where('counts.pending', 1)
            ->where('counts.decided', 2)
            ->where('filters.decision', null)
            ->has('decided.data', 2)
            ->where('decided.data.0.id', $deferred->id)
            ->where('decided.data.0.decision', 'deferred')
            ->where('decided.data.0.decided_by', 'Elena Ramos')
            ->where('decided.data.1.id', $approved->id)
            ->where('decided.data.1.decision', 'approved')
            ->where('decided.data.1.resolution_number', 'RES-1126-0001'));

    $this->actingAs($this->ceo)
        ->get(route('ceo.purchase-requests.index', ['tab' => 'decided', 'decision' => 'approved']))
        ->assertInertia(fn (Assert $page) => $page
            ->has('decided.data', 1)
            ->where('decided.data.0.id', $approved->id));
});

it('shows the earmark, items and attachments for review and defers the context', function () {
    $purchaseRequest = PurchaseRequest::factory()->earmarked()->create();
    ceoStep($purchaseRequest, $this->ceo);
    PurchaseRequestItem::factory()->create([
        'purchase_request_id' => $purchaseRequest->id,
        'item_name' => 'Bond paper',
        'unit_of_measure' => 'ream',
        'quantity_requested' => 5,
        'estimated_unit_cost' => 100,
    ]);
    $attachment = Document::factory()->create([
        'documentable_type' => PurchaseRequest::class,
        'documentable_id' => $purchaseRequest->id,
        'title' => 'Canvass sheet',
    ]);
    PurchaseRequestActivity::query()->create([
        'purchase_request_id' => $purchaseRequest->id,
        'action' => 'earmark_approved',
        'description' => 'Earmark approved and forwarded to the CEO.',
    ]);

    $this->actingAs($this->ceo)
        ->get(route('ceo.purchase-requests.show', $purchaseRequest))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('ceo/purchase-requests/show')
            ->where('can.decide', true)
            ->where('decision', null)
            ->where('nextResolutionNumber', 'RES-1126-0001')
            ->where('purchaseRequest.estimated_total', '500.00')
            ->where('purchaseRequest.items.0.name', 'Bond paper')
            ->where('purchaseRequest.items.0.total_cost', '500.00')
            ->where('purchaseRequest.documents.0.title', 'Canvass sheet')
            ->where('purchaseRequest.documents.0.url', route('files.show', $attachment))
            ->missing('purchaseRequest.documents.0.file_path')
            ->where('earmark.earmark_id', $purchaseRequest->earmark_id)
            ->where('earmark.fund', 'Regular Agency Fund (01)')
            ->where('earmark.lines.0.amount', '500.00')
            ->where('earmark.lines_total', '500.00')
            ->where('earmark.remarks', 'For office supplies')
            ->missing('departmentBudget')
            ->missing('activities')
            ->loadDeferredProps(fn (Assert $reload) => $reload
                ->has('departmentBudget')
                ->where('activities.0.description', 'Earmark approved and forwarded to the CEO.')));
});

it('shows a decided request read-only with the CEO decision', function () {
    $purchaseRequest = PurchaseRequest::factory()->earmarked()->create(['status' => 'rejected']);
    ceoStep($purchaseRequest, $this->ceo, 'rejected', ['comments' => 'Not aligned with this year priorities']);

    $this->actingAs($this->ceo)
        ->get(route('ceo.purchase-requests.show', $purchaseRequest))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->where('can.decide', false)
            ->where('nextResolutionNumber', null)
            ->where('decision.outcome', 'deferred')
            ->where('decision.reason', 'Not aligned with this year priorities')
            ->where('decision.decided_by', 'Elena Ramos'));
});

it('does not show requests the CEO never decided on', function () {
    $inBudget = PurchaseRequest::factory()->inBudgetReview()->create();
    $deferredByBudget = PurchaseRequest::factory()->create(['status' => 'rejected']);

    $this->actingAs($this->ceo)->get(route('ceo.purchase-requests.show', $inBudget))->assertForbidden();
    $this->actingAs($this->ceo)->get(route('ceo.purchase-requests.show', $deferredByBudget))->assertForbidden();
});

it('is only open to the Executive Officer', function () {
    $purchaseRequest = PurchaseRequest::factory()->earmarked()->create();
    $budgetOfficer = earmarkBudgetOfficer();

    $this->actingAs($budgetOfficer)->get(route('ceo.purchase-requests.index'))->assertForbidden();
    $this->actingAs($budgetOfficer)->get(route('ceo.purchase-requests.show', $purchaseRequest))->assertForbidden();
    $this->actingAs($budgetOfficer)
        ->post(route('ceo.purchase-requests.update', $purchaseRequest), ['decision' => 'approve'])
        ->assertForbidden();

    expect($purchaseRequest->fresh()->status)->toBe('ceo_approval');
});

it('approves a request for BAC evaluation and closes the CEO step', function () {
    Notification::fake();
    Storage::fake('local');
    tap(User::factory()->create())->assignRole('BAC Secretariat');
    $purchaseRequest = PurchaseRequest::factory()->earmarked()->create();
    $step = ceoStep($purchaseRequest, $this->ceo);
    $assignedAt = $step->assigned_at;

    $this->actingAs($this->ceo)
        ->post(route('ceo.purchase-requests.update', $purchaseRequest), ['decision' => 'approve'])
        ->assertRedirect(route('ceo.purchase-requests.index'))
        ->assertInertiaFlash('toast.message', "{$purchaseRequest->pr_number} approved and sent to BAC. Resolution RES-1126-0001.");

    expect($purchaseRequest->fresh())
        ->status->toBe('bac_evaluation')
        ->resolution_number->toBe('RES-1126-0001');

    expect($step->fresh())
        ->status->toBe('approved')
        ->approved_by->toBe($this->ceo->id)
        ->decided_at->not->toBeNull()
        ->assigned_at->toEqual($assignedAt);

    expect(WorkflowApproval::query()
        ->where('purchase_request_id', $purchaseRequest->id)
        ->where('step_name', 'bac_evaluation')
        ->exists())->toBeTrue();
});

it('requires a reason of at least ten characters to defer', function (?string $reason) {
    $purchaseRequest = PurchaseRequest::factory()->earmarked()->create();

    $this->actingAs($this->ceo)
        ->post(route('ceo.purchase-requests.update', $purchaseRequest), ['decision' => 'reject', 'rejection_reason' => $reason])
        ->assertSessionHasErrors('rejection_reason');

    expect($purchaseRequest->fresh()->status)->toBe('ceo_approval');
})->with([
    'missing' => [null],
    'too short' => ['Too short'],
]);

it('defers a request with a reason and closes the CEO step', function () {
    Notification::fake();
    $purchaseRequest = PurchaseRequest::factory()->earmarked()->create();
    $step = ceoStep($purchaseRequest, $this->ceo);

    $this->actingAs($this->ceo)
        ->post(route('ceo.purchase-requests.update', $purchaseRequest), [
            'decision' => 'reject',
            'rejection_reason' => '  Not aligned with this year priorities  ',
        ])
        ->assertRedirect(route('ceo.purchase-requests.index'))
        ->assertInertiaFlash('toast.message', "{$purchaseRequest->pr_number} deferred. The requester was notified.");

    expect($purchaseRequest->fresh())
        ->status->toBe('rejected')
        ->rejection_reason->toBe('Not aligned with this year priorities')
        ->rejected_by->toBe($this->ceo->id);

    expect($step->fresh())
        ->status->toBe('rejected')
        ->comments->toBe('Not aligned with this year priorities')
        ->approved_by->toBe($this->ceo->id)
        ->decided_at->not->toBeNull();
});

it('does not decide a request that is no longer waiting for the CEO', function () {
    $purchaseRequest = PurchaseRequest::factory()->earmarked()->create([
        'status' => 'bac_evaluation',
        'resolution_number' => 'RES-1126-0001',
        'approved_at' => now()->subHour(),
    ]);

    $this->actingAs($this->ceo)
        ->post(route('ceo.purchase-requests.update', $purchaseRequest), ['decision' => 'approve'])
        ->assertRedirect(route('ceo.purchase-requests.index'))
        ->assertInertiaFlash('toast.type', 'error')
        ->assertInertiaFlash('toast.message', "{$purchaseRequest->pr_number} was already approved on ".now()->subHour()->format('j M Y g:i A').'.');

    expect($purchaseRequest->fresh())
        ->status->toBe('bac_evaluation')
        ->resolution_number->toBe('RES-1126-0001');
});
