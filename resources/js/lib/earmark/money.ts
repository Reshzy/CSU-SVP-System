import type { Money } from '@/types/earmark';

const AMOUNT_PATTERN = /^(-?)(\d*)(?:\.(\d*))?$/;

const amountFormat = new Intl.NumberFormat('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
});

const pesoFormat = new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency: 'PHP',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
});

function clean(amount: string | number | null | undefined): string {
    return String(amount ?? '')
        .replace(/[,\s]/g, '')
        .trim();
}

/**
 * Whether the text is a non-negative amount with at most two decimal places
 * ("48200", "48,200.5", ".5"). Mirrors the server's `numeric|min:0|decimal:0,2`.
 */
export function isValidAmount(amount: string | null | undefined): boolean {
    const value = clean(amount);

    return value !== '' && /^(\d+(\.\d{0,2})?|\.\d{1,2})$/.test(value);
}

/**
 * Decimal text to integer centavos, rounding the third decimal half up
 * (mirror of `App\Support\Earmark\Money::toCentavos`). Invalid text counts as 0.
 */
export function toCentavos(amount: string | number | null | undefined): number {
    const value = clean(amount);

    if (value === '') {
        return 0;
    }

    const match = AMOUNT_PATTERN.exec(value);

    if (match === null) {
        const parsed = Number(value);

        return Number.isFinite(parsed) ? Math.round(parsed * 100) : 0;
    }

    const [, sign, whole, fraction = ''] = match;
    const digits = fraction.padEnd(3, '0');
    let centavos = Number(whole || '0') * 100 + Number(digits.slice(0, 2));

    if (Number(digits[2]) >= 5) {
        centavos += 1;
    }

    return sign === '-' ? -centavos : centavos;
}

/** Integer centavos to the wire format, e.g. 4820050 → "48200.50". */
export function fromCentavos(centavos: number): Money {
    const sign = centavos < 0 ? '-' : '';
    const absolute = Math.abs(Math.trunc(centavos));

    return `${sign}${Math.floor(absolute / 100)}.${String(absolute % 100).padStart(2, '0')}`;
}

/** "48,200.00" — for inputs and tables (no currency sign). */
export function formatAmount(centavos: number): string {
    return amountFormat.format(centavos / 100);
}

/** "₱48,200.00" — for prose, dialogs and screen readers. */
export function formatPeso(centavos: number): string {
    return pesoFormat.format(centavos / 100);
}

/**
 * What a money input stores on blur: a two-decimal string, an empty string when blank,
 * or the untouched text when it is not a valid amount (so validation can flag it).
 */
export function normalizeAmountInput(
    amount: string | null | undefined,
): string {
    const value = clean(amount);

    if (value === '') {
        return '';
    }

    return isValidAmount(value) ? fromCentavos(toCentavos(value)) : value;
}
