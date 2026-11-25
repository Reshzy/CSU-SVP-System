<?php

namespace App\Support\Earmark;

use App\Models\PurchaseRequest;
use Illuminate\Support\Facades\Cache;

/**
 * Values officers typed on earlier earmarks, offered back as combobox suggestions.
 * Derived from existing purchase requests only; there is no catalog table.
 */
class EarmarkSuggestions
{
    public const CACHE_KEY = 'earmark.suggestions';

    private const CACHE_MINUTES = 10;

    /** Most recent earmarked requests that are scanned. */
    private const SAMPLE_SIZE = 500;

    private const CODE_LIMIT = 200;

    private const VALUE_LIMIT = 50;

    /**
     * @return array{
     *     codes: list<array{code: string, description: string|null, uses: int}>,
     *     legalBases: list<string>,
     *     responsibilityCenters: list<string>,
     *     fundDetails: array<string, list<string>>,
     *     procurementTypes: list<string>
     * }
     */
    public static function all(): array
    {
        return Cache::remember(self::CACHE_KEY, now()->addMinutes(self::CACHE_MINUTES), fn (): array => self::build());
    }

    /**
     * Drop the cached suggestions after an earmark is approved or amended.
     */
    public static function forget(): void
    {
        Cache::forget(self::CACHE_KEY);
    }

    /**
     * @return array{
     *     codes: list<array{code: string, description: string|null, uses: int}>,
     *     legalBases: list<string>,
     *     responsibilityCenters: list<string>,
     *     fundDetails: array<string, list<string>>,
     *     procurementTypes: list<string>
     * }
     */
    private static function build(): array
    {
        $requests = PurchaseRequest::query()
            ->whereNotNull('earmark_id')
            ->latest('id')
            ->limit(self::SAMPLE_SIZE)
            ->get(['id', 'earmark_object_expenditures', 'legal_basis', 'earmark_responsibility_center', 'fund_cluster_code', 'fund_details', 'procurement_type']);

        /** @var array<string, array{code: string, description: string|null, uses: int}> $codes */
        $codes = [];
        $legalBases = [];
        $responsibilityCenters = [];
        $fundDetails = array_fill_keys(FundingSource::codes(), []);
        /** @var array<string, array{value: string, uses: int}> $procurementTypes */
        $procurementTypes = [];

        foreach ($requests as $purchaseRequest) {
            foreach (ObjectOfExpenditureNormalizer::normalize($purchaseRequest->earmark_object_expenditures) ?? [] as $line) {
                if ($line['code'] === null) {
                    continue;
                }

                // Requests are read newest first, so the first description seen is the most recent.
                $codes[$line['code']] ??= ['code' => $line['code'], 'description' => null, 'uses' => 0];
                $codes[$line['code']]['uses']++;
                $codes[$line['code']]['description'] ??= $line['description'];
            }

            self::count($legalBases, $purchaseRequest->legal_basis);
            self::count($responsibilityCenters, $purchaseRequest->earmark_responsibility_center);

            // Grouped case-insensitively; requests are read newest first, so the latest spelling wins.
            $procurementType = ProcurementTypes::normalize($purchaseRequest->procurement_type);

            if ($procurementType !== null) {
                $key = mb_strtolower($procurementType);
                $procurementTypes[$key] ??= ['value' => $procurementType, 'uses' => 0];
                $procurementTypes[$key]['uses']++;
            }

            if (array_key_exists((string) $purchaseRequest->fund_cluster_code, $fundDetails)) {
                self::count($fundDetails[$purchaseRequest->fund_cluster_code], $purchaseRequest->fund_details);
            }
        }

        $codes = array_values($codes);
        usort($codes, fn (array $a, array $b): int => [$b['uses'], $a['code']] <=> [$a['uses'], $b['code']]);

        return [
            'codes' => array_slice($codes, 0, self::CODE_LIMIT),
            'legalBases' => self::ranked($legalBases),
            'responsibilityCenters' => self::ranked($responsibilityCenters),
            'fundDetails' => array_map(fn (array $counts): array => self::ranked($counts), $fundDetails),
            'procurementTypes' => self::ranked(array_column($procurementTypes, 'uses', 'value')),
        ];
    }

    /**
     * @param  array<string, int>  $counts
     */
    private static function count(array &$counts, ?string $value): void
    {
        $value = trim((string) $value);

        if ($value !== '') {
            $counts[$value] = ($counts[$value] ?? 0) + 1;
        }
    }

    /**
     * Values ordered by how often they were used, most used first.
     *
     * @param  array<string, int>  $counts
     * @return list<string>
     */
    private static function ranked(array $counts): array
    {
        arsort($counts);

        return array_slice(array_map('strval', array_keys($counts)), 0, self::VALUE_LIMIT);
    }
}
