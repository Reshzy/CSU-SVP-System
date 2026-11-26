<?php

use App\Models\PurchaseRequest;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

it('adds decided_at to a legacy workflow_approvals table and backfills decision times', function () {
    Schema::table('workflow_approvals', function (Blueprint $table): void {
        $table->dropColumn('decided_at');
        $table->timestamp('approved_at')->nullable();
        $table->timestamp('rejected_at')->nullable();
    });

    $purchaseRequest = PurchaseRequest::factory()->create();
    $legacyRow = fn (string $stepName, string $status, ?string $approvedAt, ?string $rejectedAt): int => DB::table('workflow_approvals')->insertGetId([
        'purchase_request_id' => $purchaseRequest->id,
        'step_name' => $stepName,
        'status' => $status,
        'approved_at' => $approvedAt,
        'rejected_at' => $rejectedAt,
    ]);

    $approvedId = $legacyRow('budget_office_earmarking', 'approved', '2026-10-01 08:00:00', null);
    $rejectedId = $legacyRow('ceo_initial_approval', 'rejected', null, '2026-10-02 09:30:00');
    $pendingId = $legacyRow('bac_evaluation', 'pending', null, null);

    (require database_path('migrations/2026_11_26_063015_add_decided_at_to_workflow_approvals_table.php'))->up();

    $decidedAt = DB::table('workflow_approvals')->pluck('decided_at', 'id');

    expect(Schema::hasColumn('workflow_approvals', 'decided_at'))->toBeTrue()
        ->and($decidedAt[$approvedId])->toBe('2026-10-01 08:00:00')
        ->and($decidedAt[$rejectedId])->toBe('2026-10-02 09:30:00')
        ->and($decidedAt[$pendingId])->toBeNull();
});
