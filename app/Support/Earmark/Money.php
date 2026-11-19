<?php

namespace App\Support\Earmark;

/**
 * Integer-centavo money helpers so peso amounts are never compared as floats.
 */
class Money
{
    /**
     * Convert a decimal amount ("48,200.5", "48200", 48200.5) to integer centavos.
     * Digits after the second decimal place are rounded half up.
     */
    public static function toCentavos(mixed $amount): int
    {
        if ($amount === null) {
            return 0;
        }

        $value = str_replace([',', ' '], '', trim((string) $amount));

        if ($value === '') {
            return 0;
        }

        if (preg_match('/^(-?)(\d*)(?:\.(\d*))?$/', $value, $matches) !== 1) {
            return (int) round(((float) $value) * 100);
        }

        $negative = $matches[1] === '-';
        $whole = (int) ($matches[2] === '' ? '0' : $matches[2]);
        $fraction = str_pad($matches[3] ?? '', 3, '0');
        $centavos = $whole * 100 + (int) substr($fraction, 0, 2);

        if ((int) $fraction[2] >= 5) {
            $centavos++;
        }

        return $negative ? -$centavos : $centavos;
    }

    /**
     * Format centavos as a two-decimal string without separators, e.g. "48200.00".
     */
    public static function fromCentavos(int $centavos): string
    {
        $sign = $centavos < 0 ? '-' : '';
        $centavos = abs($centavos);

        return $sign.intdiv($centavos, 100).'.'.str_pad((string) ($centavos % 100), 2, '0', STR_PAD_LEFT);
    }
}
