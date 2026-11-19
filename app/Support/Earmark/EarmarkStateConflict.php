<?php

namespace App\Support\Earmark;

use App\Models\PurchaseRequest;
use App\Models\User;
use RuntimeException;

/**
 * Thrown when a purchase request left the expected earmark state before a write committed,
 * for example because another Budget Office user approved or deferred it first.
 */
class EarmarkStateConflict extends RuntimeException
{
    public function __construct(public readonly PurchaseRequest $purchaseRequest)
    {
        parent::__construct(self::describe($purchaseRequest));
    }

    private static function describe(PurchaseRequest $purchaseRequest): string
    {
        $number = $purchaseRequest->pr_number ?? 'This request';

        if ($purchaseRequest->status === 'rejected' && $purchaseRequest->rejected_by !== null) {
            return self::actedOn($number, 'deferred', $purchaseRequest->rejected_by, $purchaseRequest->rejected_at?->format('j M Y g:i A'));
        }

        if ($purchaseRequest->earmark_approved_by !== null && $purchaseRequest->status !== 'budget_office_review') {
            return self::actedOn($number, 'approved', $purchaseRequest->earmark_approved_by, $purchaseRequest->earmark_approved_at?->format('j M Y g:i A'));
        }

        return "{$number} is no longer available for this action (status: {$purchaseRequest->statusLabel()}).";
    }

    private static function actedOn(string $number, string $verb, int $userId, ?string $when): string
    {
        $name = User::query()->whereKey($userId)->value('name') ?? 'another user';

        return trim("{$number} was already {$verb} by {$name}".($when !== null ? " on {$when}" : '')).'.';
    }
}
