import { useState } from 'react';
import type { ComponentProps } from 'react';
import { Input } from '@/components/ui/input';
import {
    formatAmount,
    isValidAmount,
    normalizeAmountInput,
    toCentavos,
} from '@/lib/earmark/money';
import { cn } from '@/lib/utils';

type MoneyInputProps = Omit<
    ComponentProps<'input'>,
    'value' | 'onChange' | 'type'
> & {
    /** Two-decimal string ("48200.00"), raw text while invalid, or empty. */
    value: string | null;
    onValueChange: (value: string) => void;
};

/**
 * Peso amount field: shows "48,200.00", accepts "48200" or "48,200.5", keeps letters out,
 * and stores a two-decimal string without separators on blur. String in, string out.
 */
export function MoneyInput({
    value,
    onValueChange,
    onFocus,
    onBlur,
    className,
    ...props
}: MoneyInputProps) {
    const [draft, setDraft] = useState<string | null>(null);
    const stored = value ?? '';
    const display =
        draft ??
        (isValidAmount(stored) ? formatAmount(toCentavos(stored)) : stored);

    return (
        <Input
            {...props}
            type="text"
            inputMode="decimal"
            autoComplete="off"
            className={cn('text-right tabular-nums', className)}
            value={display}
            onFocus={(event) => {
                setDraft(stored);
                onFocus?.(event);
            }}
            onChange={(event) => {
                const cleaned = event.target.value.replace(/[^\d.,]/g, '');

                setDraft(cleaned);
                onValueChange(cleaned.replace(/,/g, ''));
            }}
            onBlur={(event) => {
                const normalized = normalizeAmountInput(draft ?? stored);

                setDraft(null);

                if (normalized !== stored) {
                    onValueChange(normalized);
                }

                onBlur?.(event);
            }}
        />
    );
}
