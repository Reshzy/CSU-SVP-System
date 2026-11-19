<?php

namespace App\Support\Earmark;

use App\Models\PurchaseRequest;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;

/**
 * Assigns EM-MMYY-#### numbers, retrying when a concurrent request took the same number.
 */
class EarmarkNumber
{
    public const MAX_ATTEMPTS = 5;

    /**
     * Mint a number and save only that column on the purchase request. Call inside a
     * transaction, before filling other attributes: each attempt runs in a savepoint so a
     * collision does not abort the outer PostgreSQL transaction.
     *
     * @throws UniqueConstraintViolationException when every attempt collides
     */
    public static function assign(PurchaseRequest $purchaseRequest): string
    {
        for ($attempt = 1; ; $attempt++) {
            $purchaseRequest->earmark_id = PurchaseRequest::generateNextEarmarkId();

            try {
                DB::transaction(fn () => $purchaseRequest->saveQuietly());

                return $purchaseRequest->earmark_id;
            } catch (UniqueConstraintViolationException $exception) {
                if ($attempt >= self::MAX_ATTEMPTS) {
                    throw $exception;
                }
            }
        }
    }
}
