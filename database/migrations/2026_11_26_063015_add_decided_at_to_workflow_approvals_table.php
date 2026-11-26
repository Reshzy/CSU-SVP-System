<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Add decided_at to legacy workflow_approvals tables the create migration skipped,
     * carrying over the legacy approved_at / rejected_at decision times.
     */
    public function up(): void
    {
        if (Schema::hasColumn('workflow_approvals', 'decided_at')) {
            return;
        }

        Schema::table('workflow_approvals', function (Blueprint $table): void {
            $table->timestamp('decided_at')->nullable();
        });

        if (Schema::hasColumns('workflow_approvals', ['approved_at', 'rejected_at'])) {
            DB::table('workflow_approvals')->update([
                'decided_at' => DB::raw('coalesce(approved_at, rejected_at)'),
            ]);
        }
    }

    /**
     * Leave the column in place. Fresh installs already have it from the create
     * migration; dropping it here would desync that earlier migration.
     */
    public function down(): void
    {
        //
    }
};
