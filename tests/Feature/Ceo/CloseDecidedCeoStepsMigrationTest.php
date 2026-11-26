<?php

use App\Models\PurchaseRequest;
use App\Models\User;
use App\Models\WorkflowApproval;

it('closes CEO steps left pending by earlier decisions and leaves waiting requests alone', function () {
    $ceo = User::factory()->create();
    $step = fn (PurchaseRequest $purchaseRequest): WorkflowApproval => WorkflowApproval::factory()->create([
        'purchase_request_id' => $purchaseRequest->id,
        'step_name' => 'ceo_initial_approval',
        'step_order' => 3,
        'approver_id' => $ceo->id,
        'status' => 'pending',
    ]);

    $approved = $step(PurchaseRequest::factory()->earmarked()->create([
        'status' => 'bac_evaluation',
        'resolution_number' => 'RES-1026-0001',
        'procurement_method_set_by' => $ceo->id,
        'approved_at' => '2026-10-01 08:00:00',
    ]));
    $deferred = $step(PurchaseRequest::factory()->earmarked()->create([
        'status' => 'rejected',
        'rejected_by' => $ceo->id,
        'rejected_at' => '2026-10-02 09:30:00',
        'rejection_reason' => 'Not aligned with this year priorities',
    ]));
    $waiting = $step(PurchaseRequest::factory()->earmarked()->create());

    (require database_path('migrations/2026_11_26_073135_close_decided_ceo_initial_approval_steps.php'))->up();

    expect($approved->fresh())
        ->status->toBe('approved')
        ->approved_by->toBe($ceo->id)
        ->decided_at->toDateTimeString()->toBe('2026-10-01 08:00:00');

    expect($deferred->fresh())
        ->status->toBe('rejected')
        ->approved_by->toBe($ceo->id)
        ->comments->toBe('Not aligned with this year priorities')
        ->decided_at->toDateTimeString()->toBe('2026-10-02 09:30:00');

    expect($waiting->fresh())
        ->status->toBe('pending')
        ->decided_at->toBeNull();
});
