import { formatAmount, formatPeso, toCentavos } from '@/lib/earmark/money';
import { cn } from '@/lib/utils';

type MoneyProps = {
    /** A decimal string ("48200.00") or integer centavos. */
    amount?: string | null;
    centavos?: number;
    /** Prefix the peso sign in the visible text. */
    withSign?: boolean;
    className?: string;
};

/** Read-only amount in tabular numerals; screen readers always hear "₱48,200.00". */
export function Money({
    amount,
    centavos,
    withSign = false,
    className,
}: MoneyProps) {
    const value = centavos ?? toCentavos(amount);
    const peso = formatPeso(value);

    return (
        <span className={cn('tabular-nums', className)}>
            <span aria-hidden>{withSign ? peso : formatAmount(value)}</span>
            <span className="sr-only">{peso}</span>
        </span>
    );
}
