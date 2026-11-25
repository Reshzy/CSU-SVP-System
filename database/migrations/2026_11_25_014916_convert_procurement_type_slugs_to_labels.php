<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Procurement type becomes free text typed by the Budget Office, so the old enum slugs
 * are rewritten as the labels that print on the earmark.
 */
return new class extends Migration
{
    /**
     * @var array<string, string>
     */
    private const SLUG_LABELS = [
        'supplies_materials' => 'Supplies and Materials',
        'equipment' => 'Equipment',
        'infrastructure' => 'Infrastructure',
        'services' => 'Services',
        'consulting_services' => 'Consulting Services',
    ];

    /**
     * Run the migrations.
     */
    public function up(): void
    {
        foreach (self::SLUG_LABELS as $slug => $label) {
            DB::table('purchase_requests')->where('procurement_type', $slug)->update(['procurement_type' => $label]);
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        foreach (self::SLUG_LABELS as $slug => $label) {
            DB::table('purchase_requests')->where('procurement_type', $label)->update(['procurement_type' => $slug]);
        }
    }
};
