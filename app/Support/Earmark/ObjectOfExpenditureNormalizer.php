<?php

namespace App\Support\Earmark;

/**
 * One copy of the Object of Expenditures rules: trimming, dropping empty rows and centavo math.
 */
class ObjectOfExpenditureNormalizer
{
    /**
     * Trim values, drop fully empty rows and store an empty list as null.
     *
     * @param  array<int, mixed>|null  $rows
     * @return list<array{code: string|null, description: string|null, amount: string|null}>|null
     */
    public static function normalize(?array $rows): ?array
    {
        $normalized = [];

        foreach ($rows ?? [] as $row) {
            if (! is_array($row)) {
                continue;
            }

            $code = self::blankToNull($row['code'] ?? null);
            $description = self::blankToNull($row['description'] ?? null);
            $amount = self::blankToNull($row['amount'] ?? null);

            if ($code === null && $description === null && $amount === null) {
                continue;
            }

            $normalized[] = [
                'code' => $code,
                'description' => $description,
                'amount' => $amount === null ? null : Money::fromCentavos(Money::toCentavos($amount)),
            ];
        }

        return $normalized === [] ? null : $normalized;
    }

    /**
     * @param  array<int, mixed>|null  $rows
     */
    public static function hasAmounts(?array $rows): bool
    {
        foreach (self::normalize($rows) ?? [] as $row) {
            if ($row['amount'] !== null) {
                return true;
            }
        }

        return false;
    }

    /**
     * @param  array<int, mixed>|null  $rows
     */
    public static function sumCentavos(?array $rows): int
    {
        $total = 0;

        foreach (self::normalize($rows) ?? [] as $row) {
            $total += Money::toCentavos($row['amount']);
        }

        return $total;
    }

    /**
     * Printed label: "code. description", or whichever one is present.
     *
     * @param  array{code?: string|null, description?: string|null}  $row
     */
    public static function label(array $row): string
    {
        $code = self::blankToNull($row['code'] ?? null);
        $description = self::blankToNull($row['description'] ?? null);

        if ($code !== null && $description !== null) {
            return "{$code}. {$description}";
        }

        return $code ?? $description ?? '';
    }

    private static function blankToNull(mixed $value): ?string
    {
        if ($value === null) {
            return null;
        }

        $value = trim((string) $value);

        return $value === '' ? null : $value;
    }
}
