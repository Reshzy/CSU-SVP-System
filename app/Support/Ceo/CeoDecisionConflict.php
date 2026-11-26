<?php

namespace App\Support\Ceo;

use App\Models\PurchaseRequest;
use App\Models\User;
use RuntimeException;

/**
 * Thrown when a purchase request is no longer waiting for the CEO by the time a decision
 * commits, for example after a double submit or a decision in another tab.
 */
class CeoDecisionConflict extends RuntimeException
{
    public function __construct(public readonly PurchaseRequest $purchaseRequest)
    {
        parent::__construct(self::describe($purchaseRequest));
    }

    private static function describe(PurchaseRequest $purchaseRequest): string
    {
        $number = $purchaseRequest->pr_number ?? 'This request';

        if ($purchaseRequest->status === 'rejected') {
            $name = $purchaseRequest->rejected_by === null
                ? null
                : User::query()->whereKey($purchaseRequest->rejected_by)->value('name');

            return self::sentence($number, 'deferred', $name, $purchaseRequest->rejected_at?->format('j M Y g:i A'));
        }

        if (filled($purchaseRequest->resolution_number)) {
            return self::sentence($number, 'approved', null, $purchaseRequest->approved_at?->format('j M Y g:i A'));
        }

        return "{$number} is no longer waiting for your decision (status: {$purchaseRequest->statusLabel()}).";
    }

    private static function sentence(string $number, string $verb, ?string $name, ?string $when): string
    {
        return "{$number} was already {$verb}"
            .($name !== null ? " by {$name}" : '')
            .($when !== null ? " on {$when}" : '')
            .'.';
    }
}
