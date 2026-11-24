<?php

namespace App\Support\Earmark;

use App\Models\PurchaseRequest;
use App\Models\PurchaseRequestActivity;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;

/**
 * Earmark amendments as structured, readable changes (instead of raw JSON) for the
 * amend workspace's history panel.
 */
class AmendmentHistory
{
    public const PER_PAGE = 10;

    public const PAGE_NAME = 'amendments_page';

    /**
     * Labels in display order; fields not listed here are not shown.
     *
     * @var array<string, string>
     */
    public const LABELS = [
        'fund_cluster_code' => 'Fund cluster',
        'fund_details' => 'Fund details',
        'funding_source' => 'Printed fund',
        'legal_basis' => 'Legal basis',
        'earmark_date_to' => 'Valid until',
        'earmark_programs_activities' => 'Programs / projects / activities',
        'earmark_responsibility_center' => 'Responsibility center',
        'earmark_object_expenditures' => 'Object of expenditures',
        'estimated_total' => 'Approved total',
        'current_step_notes' => 'Remarks',
    ];

    public static function paginate(PurchaseRequest $purchaseRequest): LengthAwarePaginator
    {
        return PurchaseRequestActivity::query()
            ->with('user:id,name')
            ->where('purchase_request_id', $purchaseRequest->id)
            ->where('action', 'earmark_amended')
            ->latest('id')
            ->paginate(self::PER_PAGE, ['id', 'user_id', 'old_value', 'new_value', 'created_at'], self::PAGE_NAME)
            ->through(fn (PurchaseRequestActivity $activity): array => self::entry($activity));
    }

    /**
     * @return array{
     *     id: int,
     *     created_at: string|null,
     *     user: string|null,
     *     reason: string|null,
     *     changes: list<array<string, mixed>>
     * }
     */
    public static function entry(PurchaseRequestActivity $activity): array
    {
        $old = is_array($activity->old_value) ? $activity->old_value : [];
        $new = is_array($activity->new_value) ? $activity->new_value : [];
        $changes = [];

        foreach (self::LABELS as $field => $label) {
            if (! array_key_exists($field, $old) && ! array_key_exists($field, $new)) {
                continue;
            }

            $changes[] = $field === 'earmark_object_expenditures'
                ? [
                    'field' => $field,
                    'label' => $label,
                    'type' => 'lines',
                    'old' => self::lines($old[$field] ?? null),
                    'new' => self::lines($new[$field] ?? null),
                ]
                : [
                    'field' => $field,
                    'label' => $label,
                    'type' => 'scalar',
                    'old' => self::scalar($old[$field] ?? null),
                    'new' => self::scalar($new[$field] ?? null),
                ];
        }

        $reason = self::scalar($new['amendment_reason'] ?? null);

        return [
            'id' => $activity->id,
            'created_at' => $activity->created_at?->toIso8601String(),
            'user' => $activity->user?->name,
            'reason' => $reason,
            'changes' => $changes,
        ];
    }

    /**
     * @return list<array{code: string|null, description: string|null, amount: string|null}>
     */
    private static function lines(mixed $rows): array
    {
        return ObjectOfExpenditureNormalizer::normalize(is_array($rows) ? $rows : null) ?? [];
    }

    private static function scalar(mixed $value): ?string
    {
        if ($value === null || is_array($value)) {
            return null;
        }

        $value = trim((string) $value);

        return $value === '' ? null : $value;
    }
}
