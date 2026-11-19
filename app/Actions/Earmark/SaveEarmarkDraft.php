<?php

namespace App\Actions\Earmark;

use App\Models\PurchaseRequest;
use App\Models\User;
use App\Policies\EarmarkPolicy;
use App\Support\Earmark\EarmarkAttributes;
use App\Support\Earmark\EarmarkStateConflict;
use Illuminate\Support\Facades\DB;

/**
 * Saves earmark working values during review. Never changes the status, the approved
 * total or the earmark number, and writes no activity (drafts are working state).
 */
class SaveEarmarkDraft
{
    public function __construct(private EarmarkPolicy $policy) {}

    /**
     * @param  array<string, mixed>  $input  Validated SaveEarmarkDraftRequest data
     *
     * @throws EarmarkStateConflict when the request left Budget Office review first
     */
    public function handle(PurchaseRequest $purchaseRequest, User $officer, array $input): PurchaseRequest
    {
        return DB::transaction(function () use ($purchaseRequest, $officer, $input): PurchaseRequest {
            $locked = PurchaseRequest::query()->whereKey($purchaseRequest->id)->lockForUpdate()->firstOrFail();

            if (! $this->policy->saveDraft($officer, $locked)) {
                throw new EarmarkStateConflict($locked);
            }

            $attributes = EarmarkAttributes::fromInput($locked, $input);
            unset($attributes['estimated_total']);

            $locked->fill([
                ...$attributes,
                'earmark_draft_saved_at' => now(),
                'earmark_draft_saved_by' => $officer->id,
            ])->save();

            return $locked;
        });
    }
}
