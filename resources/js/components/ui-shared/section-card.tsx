import { CircleAlert, CircleCheck, CircleDashed } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export type SectionStatus =
    | { state: 'complete' }
    | { state: 'incomplete'; count: number }
    | { state: 'attention'; count: number }
    | { state: 'none' };

type SectionCardProps = {
    id: string;
    step?: number;
    title: string;
    description?: string;
    status?: SectionStatus;
    /** Called when the status chip is clicked (e.g. focus the first problem). */
    onStatusClick?: () => void;
    children: ReactNode;
    className?: string;
};

function StatusChip({
    status,
    onClick,
}: {
    status: SectionStatus;
    onClick?: () => void;
}) {
    if (status.state === 'none') {
        return null;
    }

    if (status.state === 'complete') {
        return (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                <CircleCheck className="size-3.5" aria-hidden />
                Complete
            </span>
        );
    }

    const attention = status.state === 'attention';
    const label = attention
        ? `Needs attention · ${status.count}`
        : `${status.count} to complete`;

    return (
        <button
            type="button"
            onClick={onClick}
            className={cn(
                'focus-ring inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium',
                attention
                    ? 'bg-destructive/10 text-destructive'
                    : 'bg-muted text-muted-foreground',
            )}
        >
            {attention ? (
                <CircleAlert className="size-3.5" aria-hidden />
            ) : (
                <CircleDashed className="size-3.5" aria-hidden />
            )}
            {label}
        </button>
    );
}

/** A numbered form section with a completion chip in its heading. */
export function SectionCard({
    id,
    step,
    title,
    description,
    status = { state: 'none' },
    onStatusClick,
    children,
    className,
}: SectionCardProps) {
    const headingId = `${id}-heading`;

    return (
        <section
            id={id}
            aria-labelledby={headingId}
            className={cn('bg-card scroll-mt-4 rounded-lg border', className)}
        >
            <header className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3 sm:px-5">
                <div className="flex items-center gap-2.5">
                    {step !== undefined && (
                        <span
                            className="bg-muted text-muted-foreground grid size-6 shrink-0 place-items-center rounded-full text-xs font-semibold tabular-nums"
                            aria-hidden
                        >
                            {step}
                        </span>
                    )}
                    <div>
                        <h2
                            id={headingId}
                            className="text-sm font-semibold tracking-tight"
                        >
                            {title}
                        </h2>
                        {description && (
                            <p className="text-muted-foreground text-xs">
                                {description}
                            </p>
                        )}
                    </div>
                </div>
                <StatusChip status={status} onClick={onStatusClick} />
            </header>
            <div className="grid gap-5 p-4 sm:p-5">{children}</div>
        </section>
    );
}
