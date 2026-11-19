<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('purchase_requests', function (Blueprint $table) {
            $table->date('earmark_date')->nullable()->after('earmark_id');
            $table->timestamp('earmark_approved_at')->nullable()->after('earmark_date_to');
            $table->foreignId('earmark_approved_by')->nullable()->after('earmark_approved_at')->constrained('users')->nullOnDelete();
            $table->timestamp('earmark_draft_saved_at')->nullable()->after('earmark_approved_by');
            $table->foreignId('earmark_draft_saved_by')->nullable()->after('earmark_draft_saved_at')->constrained('users')->nullOnDelete();

            $table->index(['status', 'status_updated_at']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('purchase_requests', function (Blueprint $table) {
            $table->dropIndex(['status', 'status_updated_at']);
            $table->dropConstrainedForeignId('earmark_draft_saved_by');
            $table->dropColumn('earmark_draft_saved_at');
            $table->dropConstrainedForeignId('earmark_approved_by');
            $table->dropColumn(['earmark_approved_at', 'earmark_date']);
        });
    }
};
