import { CircleAlert } from 'lucide-react';
import type { Ref } from 'react';
import { fieldElementId, fieldLabel } from '@/lib/earmark/fields';

export type SummaryError = { key: string; message: string };

/** Focus the input behind an error key and bring it into view. */
export function focusField(errorKey: string): void {
    const element = document.getElementById(fieldElementId(errorKey));

    element?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    element?.focus({ preventScroll: true });
}

/** "3 problems need attention", each linking to its field. Focused after a failed submit. */
export function ErrorSummary({
    errors,
    summaryRef,
}: {
    errors: SummaryError[];
    summaryRef: Ref<HTMLDivElement>;
}) {
    if (errors.length === 0) {
        return null;
    }

    return (
        <div
            ref={summaryRef}
            role="alert"
            tabIndex={-1}
            aria-labelledby="error-summary-title"
            className="border-destructive/40 bg-destructive/5 focus-ring grid gap-2 rounded-lg border p-4"
        >
            <p
                id="error-summary-title"
                className="text-destructive flex items-center gap-2 text-sm font-semibold"
            >
                <CircleAlert className="size-4" aria-hidden />
                {errors.length === 1
                    ? '1 problem needs attention'
                    : `${errors.length} problems need attention`}
            </p>
            <ul className="grid gap-1 pl-6 text-sm">
                {errors.map((error) => (
                    <li key={error.key} className="list-disc">
                        <a
                            href={`#${fieldElementId(error.key)}`}
                            className="text-foreground underline-offset-4 hover:underline"
                            onClick={(event) => {
                                event.preventDefault();
                                focusField(error.key);
                            }}
                        >
                            <span className="font-medium">
                                {fieldLabel(error.key)}:
                            </span>{' '}
                            {error.message}
                        </a>
                    </li>
                ))}
            </ul>
        </div>
    );
}
