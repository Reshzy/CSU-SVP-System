<?php

namespace App\Actions\Earmark;

use App\Models\PurchaseRequest;
use App\Models\User;
use App\Policies\EarmarkPolicy;
use App\Services\PurchaseRequestActivityLogger;
use App\Support\Earmark\EarmarkAttributes;
use App\Support\Earmark\EarmarkSnapshot;
use App\Support\Earmark\EarmarkStateConflict;
use App\Support\Earmark\EarmarkSuggestions;
use App\Support\Earmark\Money;
use App\Support\Earmark\ObjectOfExpenditureNormalizer;
use Illuminate\Support\Facades\DB;

/**
 * Amends an approved earmark without moving the purchase request in the workflow.
 */
class AmendEarmark
{
    public function __construct(
        private EarmarkPolicy $policy,
        private PurchaseRequestActivityLogger $activityLogger,
    ) {}

    /**
     * @param  array<string, mixed>  $input  Validated AmendEarmarkRequest data
     * @return list<string> The changed fields; empty when nothing changed
     *
     * @throws EarmarkStateConflict when the earmark can no longer be amended
     */
    public function handle(PurchaseRequest $purchaseRequest, User $officer, array $input): array
    {
        $changed = $this->amend($purchaseRequest, $officer, $input);

        if ($changed !== []) {
            EarmarkSuggestions::forget();
        }

        return $changed;
    }

    /**
     * @param  array<string, mixed>  $input
     * @return list<string>
     */
    private function amend(PurchaseRequest $purchaseRequest, User $officer, array $input): array
    {
        return DB::transaction(function () use ($purchaseRequest, $officer, $input): array {
            $locked = PurchaseRequest::query()->whereKey($purchaseRequest->id)->lockForUpdate()->firstOrFail();

            if (! $this->policy->amend($officer, $locked)) {
                throw new EarmarkStateConflict($locked);
            }

            $before = EarmarkSnapshot::of($locked);
            $reason = trim((string) ($input['amendment_reason'] ?? ''));
            $attributes = EarmarkAttributes::fromInput($locked, $input);
            unset($attributes['procurement_type'], $attributes['pr_title'], $attributes['estimated_total']);

            $locked->fill($attributes);

            $lines = $locked->earmark_object_expenditures;

            if (ObjectOfExpenditureNormalizer::hasAmounts($lines) && ObjectOfExpenditureNormalizer::sumCentavos($lines) > 0) {
                $locked->estimated_total = Money::fromCentavos(ObjectOfExpenditureNormalizer::sumCentavos($lines));
            }

            $after = EarmarkSnapshot::of($locked);
            $changed = array_values(array_filter(
                EarmarkSnapshot::AMENDABLE_FIELDS,
                fn (string $field): bool => $before[$field] !== $after[$field],
            ));

            if ($changed === []) {
                return [];
            }

            $locked->save();

            $count = count($changed);

            $this->activityLogger->log(
                $locked,
                'earmark_amended',
                "Earmark amended: {$count} field(s) updated",
                oldValue: array_intersect_key($before, array_flip($changed)),
                newValue: [
                    ...array_intersect_key($after, array_flip($changed)),
                    'amendment_reason' => $reason,
                ],
            );

            return $changed;
        });
    }
}
