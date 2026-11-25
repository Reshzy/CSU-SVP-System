<?php

namespace App\Support\Earmark;

use Carbon\CarbonInterface;

/**
 * Procurement type typed by the Budget Office when earmarking (`purchase_requests.procurement_type`).
 * Any text is allowed; the presets are only offered as quick picks. It prints in capitals before
 * the PR number on the earmark.
 */
class ProcurementTypes
{
    public const MAX_LENGTH = 100;

    /**
     * @var list<string>
     */
    private const PRESETS = [
        'Supplies and Materials',
        'Equipment',
        'Infrastructure',
        'Services',
        'Consulting Services',
    ];

    /**
     * @return list<string>
     */
    public static function presets(): array
    {
        return self::PRESETS;
    }

    /**
     * Trimmed, with runs of whitespace collapsed to one space. Null when empty.
     */
    public static function normalize(mixed $value): ?string
    {
        if ($value === null) {
            return null;
        }

        $value = trim((string) preg_replace('/\s+/u', ' ', (string) $value));

        return $value === '' ? null : $value;
    }

    /**
     * The value as printed on the earmark, e.g. "SUPPLIES AND MATERIALS".
     */
    public static function printed(?string $value): ?string
    {
        $value = self::normalize($value);

        return $value === null ? null : mb_strtoupper($value);
    }

    /**
     * The PR line under Remarks: "[{PROCUREMENT TYPE} ]PR. NO. {number}[ DATED: {m.d.Y}]", with
     * PR-MMYY-#### shown as MMYY.####, e.g. "SUPPLIES AND MATERIALS PR. NO. 1126.0001 DATED: 11.19.2026".
     */
    public static function purchaseRequestLine(?string $procurementType, ?string $prNumber, ?CarbonInterface $createdAt): string
    {
        $number = (string) $prNumber;

        if (preg_match('/^PR-(\d{4})-(\d{4})$/', $number, $matches) === 1) {
            $number = $matches[1].'.'.$matches[2];
        }

        $line = 'PR. NO. '.$number;

        if ($createdAt !== null) {
            $line .= ' DATED: '.$createdAt->format('m.d.Y');
        }

        $printed = self::printed($procurementType);

        return $printed === null ? $line : "{$printed} {$line}";
    }
}
