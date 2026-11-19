<?php

namespace App\Support\Earmark;

/**
 * Single source for fund clusters, fund-detail presets and the printed fund string.
 */
class FundingSource
{
    /**
     * @var array<string, string>
     */
    private const LABELS = [
        '01' => 'Regular Agency Fund',
        '05' => 'Off-Budgetary Funds',
        '06' => 'Internally Generated Income (IGE)',
        '07' => 'Trust Receipts',
    ];

    /**
     * @var array<string, list<string>>
     */
    private const PRESETS = [
        '01' => ['General Fund - New General Appropriations - Specific Budget of National'],
    ];

    /**
     * @return list<string>
     */
    public static function codes(): array
    {
        return array_keys(self::LABELS);
    }

    public static function label(?string $code): ?string
    {
        return self::LABELS[$code ?? ''] ?? null;
    }

    /**
     * Options for a fund cluster picker.
     *
     * @return list<array{value: string, label: string}>
     */
    public static function options(): array
    {
        return array_map(
            fn (string $code): array => ['value' => $code, 'label' => $code.' - '.self::LABELS[$code]],
            self::codes(),
        );
    }

    /**
     * Fund-detail presets keyed by cluster code; every cluster is present.
     *
     * @return array<string, list<string>>
     */
    public static function presets(): array
    {
        $presets = [];

        foreach (self::codes() as $code) {
            $presets[$code] = self::PRESETS[$code] ?? [];
        }

        return $presets;
    }

    /**
     * "{Label} ({code})" or "{Label} - {details} ({code})". Null for an empty or unknown cluster.
     */
    public static function format(?string $code, ?string $details = null): ?string
    {
        $label = self::label($code);

        if ($label === null) {
            return null;
        }

        $details = trim((string) preg_replace('/\s*\(\d{2}\)\s*$/', '', trim((string) $details)));

        return $details === ''
            ? "{$label} ({$code})"
            : "{$label} - {$details} ({$code})";
    }
}
