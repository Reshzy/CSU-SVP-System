import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** Compact card used in the workspace's context rail. */
export function RailCard({
    title,
    action,
    children,
    className,
}: {
    title: string;
    action?: ReactNode;
    children: ReactNode;
    className?: string;
}) {
    return (
        <section
            className={cn('bg-card rounded-lg border', className)}
            aria-label={title}
        >
            <header className="flex items-center justify-between gap-2 border-b px-4 py-2.5">
                <h3 className="eyebrow text-muted-foreground">{title}</h3>
                {action}
            </header>
            <div className="grid gap-3 p-4 text-sm">{children}</div>
        </section>
    );
}

/** One "label … value" line inside a rail card. */
export function RailRow({
    label,
    children,
    emphasis = false,
}: {
    label: string;
    children: ReactNode;
    emphasis?: boolean;
}) {
    return (
        <div className="flex items-baseline justify-between gap-3">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className={cn('text-right', emphasis && 'font-semibold')}>
                {children}
            </dd>
        </div>
    );
}
