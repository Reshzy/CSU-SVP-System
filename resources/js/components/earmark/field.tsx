import type { ReactNode } from 'react';
import InputError from '@/components/input-error';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

/** aria attributes that tie an input to its hint and error text. */
export function fieldAria(
    id: string,
    error: string | undefined,
    hasHint = false,
): { 'aria-invalid': boolean; 'aria-describedby': string | undefined } {
    const describedBy = [
        hasHint ? `${id}-hint` : null,
        error ? `${id}-error` : null,
    ]
        .filter(Boolean)
        .join(' ');

    return {
        'aria-invalid': Boolean(error),
        'aria-describedby': describedBy === '' ? undefined : describedBy,
    };
}

type FieldProps = {
    id: string;
    label: string;
    required?: boolean;
    hint?: ReactNode;
    error?: string;
    /** Right-aligned extra in the label row (e.g. a helper button). */
    action?: ReactNode;
    children: ReactNode;
    className?: string;
};

/** Label, control, hint and error text for one workspace field. */
export function Field({
    id,
    label,
    required = false,
    hint,
    error,
    action,
    children,
    className,
}: FieldProps) {
    return (
        <div className={cn('grid gap-2', className)}>
            <div className="flex min-h-5 items-center justify-between gap-2">
                <Label htmlFor={id}>
                    {label}
                    {required && (
                        <span className="text-destructive" aria-hidden>
                            *
                        </span>
                    )}
                    {required && <span className="sr-only">(required)</span>}
                </Label>
                {action}
            </div>
            {children}
            {hint && (
                <p id={`${id}-hint`} className="text-muted-foreground text-xs">
                    {hint}
                </p>
            )}
            <InputError id={`${id}-error`} message={error} />
        </div>
    );
}

/** "120 / 2000", turning amber from 90 % of the limit. */
export function CharacterCount({
    value,
    max,
}: {
    value: string | null;
    max: number;
}) {
    const length = (value ?? '').length;

    return (
        <span
            className={cn(
                'text-xs tabular-nums',
                length > max
                    ? 'text-destructive'
                    : length >= max * 0.9
                      ? 'text-amber-700 dark:text-amber-400'
                      : 'text-muted-foreground',
            )}
        >
            {length.toLocaleString('en-PH')} / {max.toLocaleString('en-PH')}
        </span>
    );
}
