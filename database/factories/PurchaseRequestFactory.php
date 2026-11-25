<?php

namespace Database\Factories;

use App\Models\Department;
use App\Models\PurchaseRequest;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<PurchaseRequest>
 */
class PurchaseRequestFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'pr_title' => fake()->sentence(4),
            'department_id' => Department::factory(),
            'requester_id' => User::factory(),
            'status' => 'supply_office_review',
            'is_archived' => false,
            'purpose' => fake()->paragraph(),
            'justification' => fake()->sentence(),
            'date_needed' => now()->addWeeks(2)->toDateString(),
            'estimated_total' => 0,
            'fund_cluster_code' => '01',
            'funding_source' => PurchaseRequest::formatFundingSourceFromFundCluster('01'),
            'has_ppmp' => true,
            'submitted_at' => now(),
        ];
    }

    public function archived(): static
    {
        return $this->state(fn (array $attributes) => [
            'is_archived' => true,
        ]);
    }

    /**
     * Activated by Supply and waiting for the Budget Office to earmark it.
     */
    public function inBudgetReview(): static
    {
        return $this->state(fn (array $attributes) => [
            'status' => 'budget_office_review',
            'status_updated_at' => now(),
        ]);
    }

    /**
     * Earmark approved by the Budget Office and forwarded to the CEO.
     */
    public function earmarked(): static
    {
        return $this->state(fn (array $attributes) => [
            'status' => 'ceo_approval',
            'earmark_id' => 'EM-'.now()->format('my').'-'.fake()->unique()->numerify('####'),
            'earmark_date' => today()->toDateString(),
            'earmark_date_to' => today()->addMonth()->toDateString(),
            'earmark_approved_at' => now(),
            'estimated_total' => 500,
            'fund_cluster_code' => '01',
            'fund_details' => null,
            'funding_source' => PurchaseRequest::formatFundingSourceFromFundCluster('01'),
            'procurement_type' => 'Supplies and Materials',
            'legal_basis' => 'Section 86 of RA 9184',
            'earmark_programs_activities' => 'Instruction',
            'earmark_responsibility_center' => 'CICS',
            'earmark_object_expenditures' => [
                ['code' => '(5020301000)', 'description' => 'Office Supplies Expense', 'amount' => '500.00'],
            ],
            'current_step_notes' => 'For office supplies',
        ]);
    }

    public function withStatus(string $status): static
    {
        return $this->state(fn (array $attributes) => [
            'status' => $status,
        ]);
    }
}
