<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Close CEO approval steps left pending by decisions made before the CEO controller
     * recorded them, so past approvals and deferrals appear in the CEO's Decided queue.
     * Requests still waiting for the CEO, and steps already closed, are left alone.
     */
    public function up(): void
    {
        $columns = array_flip(Schema::getColumnListing('workflow_approvals'));

        DB::table('workflow_approvals')
            ->join('purchase_requests', 'purchase_requests.id', '=', 'workflow_approvals.purchase_request_id')
            ->where('workflow_approvals.step_name', 'ceo_initial_approval')
            ->where('workflow_approvals.status', 'pending')
            ->where('purchase_requests.status', '!=', 'ceo_approval')
            ->orderBy('workflow_approvals.id')
            ->get([
                'workflow_approvals.id as step_id',
                'workflow_approvals.approver_id',
                'purchase_requests.status as request_status',
                'purchase_requests.resolution_number',
                'purchase_requests.procurement_method_set_by',
                'purchase_requests.approved_at',
                'purchase_requests.rejected_by',
                'purchase_requests.rejected_at',
                'purchase_requests.rejection_reason',
                'purchase_requests.status_updated_at',
            ])
            ->each(function (object $row) use ($columns): void {
                $decision = match (true) {
                    filled($row->resolution_number) => [
                        'status' => 'approved',
                        'approved_by' => $row->procurement_method_set_by ?? $row->approver_id,
                        'decided_at' => $row->approved_at ?? $row->status_updated_at,
                    ],
                    $row->request_status === 'rejected' => [
                        'status' => 'rejected',
                        'approved_by' => $row->rejected_by ?? $row->approver_id,
                        'decided_at' => $row->rejected_at ?? $row->status_updated_at,
                        'comments' => $row->rejection_reason,
                    ],
                    default => null,
                };

                if ($decision === null) {
                    return;
                }

                DB::table('workflow_approvals')
                    ->where('id', $row->step_id)
                    ->update(array_intersect_key([...$decision, 'updated_at' => now()], $columns));
            });
    }

    /**
     * Leave the closed steps in place: they record decisions that were really made.
     */
    public function down(): void
    {
        //
    }
};
