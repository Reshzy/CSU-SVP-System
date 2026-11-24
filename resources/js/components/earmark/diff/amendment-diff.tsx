import { Minus, Pencil, Plus } from 'lucide-react';
import type { ReactNode } from 'react';
import { Money } from '@/components/ui-shared/money';
import { diffLines } from '@/lib/earmark/amendment-diff';
import type { LineDiffKind } from '@/lib/earmark/amendment-diff';
import { formatDisplayDate } from '@/lib/earmark/dates';
import { cn } from '@/lib/utils';
import type {
    AmendmentChange,
    LinesChange,
    ObjectOfExpenditureRow,
    ScalarChange,
} from '@/types/earmark';

type Props = {
    changes: AmendmentChange[];
    /** Display text for a fund cluster code, e.g. "01 - Regular Agency Fund". */
    clusterLabel?: (code: string) => string;
    className?: string;
};

const EMPTY = <span className="text-muted-foreground italic">empty</span>;

function scalarValue(
    change: ScalarChange,
    value: string | null,
    clusterLabel?: (code: string) => string,
): ReactNode {
    if (value === null) {
        return EMPTY;
    }

    switch (change.field) {
        case 'estimated_total':
            return <Money amount={value} withSign />;
        case 'earmark_date_to':
            return formatDisplayDate(value);
        case 'fund_cluster_code':
            return clusterLabel?.(value) ?? value;
        default:
            return value;
    }
}

function ScalarDiff({
    change,
    clusterLabel,
}: {
    change: ScalarChange;
    clusterLabel?: (code: string) => string;
}) {
    return (
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm">
            <dt className="text-muted-foreground">Before</dt>
            <dd className="break-words">
                <del className="text-muted-foreground decoration-1">
                    {scalarValue(change, change.old, clusterLabel)}
                </del>
            </dd>
            <dt className="text-muted-foreground">After</dt>
            <dd className="font-medium break-words">
                <ins className="no-underline">
                    {scalarValue(change, change.new, clusterLabel)}
                </ins>
            </dd>
        </dl>
    );
}

const KIND_META: Record<
    Exclude<LineDiffKind, 'unchanged'>,
    { label: string; icon: typeof Plus; className: string }
> = {
    added: {
        label: 'Added',
        icon: Plus,
        className: 'text-emerald-700 dark:text-emerald-400',
    },
    removed: {
        label: 'Removed',
        icon: Minus,
        className: 'text-destructive',
    },
    changed: {
        label: 'Changed',
        icon: Pencil,
        className: 'text-amber-700 dark:text-amber-400',
    },
};

function lineLabel(row: ObjectOfExpenditureRow): string {
    if (row.code && row.description) {
        return `${row.code}. ${row.description}`;
    }

    return row.code ?? row.description ?? '(no label)';
}

function LineValue({ row }: { row: ObjectOfExpenditureRow }) {
    return (
        <span className="flex items-baseline justify-between gap-3">
            <span className="min-w-0 break-words">{lineLabel(row)}</span>
            {row.amount === null ? (
                <span className="text-muted-foreground shrink-0">—</span>
            ) : (
                <Money amount={row.amount} className="shrink-0" />
            )}
        </span>
    );
}

function LinesDiff({ change }: { change: LinesChange }) {
    const rows = diffLines(change.old, change.new);

    if (rows.length === 0) {
        return (
            <p className="text-muted-foreground text-sm">All lines removed.</p>
        );
    }

    return (
        <ul className="divide-y rounded-md border text-sm">
            {rows.map((row, index) => {
                const meta =
                    row.kind === 'unchanged' ? null : KIND_META[row.kind];
                const Icon = meta?.icon;

                return (
                    <li
                        key={index}
                        className={cn(
                            'grid gap-1 px-3 py-2',
                            row.kind === 'unchanged' && 'text-muted-foreground',
                        )}
                    >
                        <span
                            className={cn(
                                'inline-flex items-center gap-1 text-xs font-medium',
                                meta?.className ?? 'text-muted-foreground',
                            )}
                        >
                            {Icon && <Icon className="size-3.5" aria-hidden />}
                            {meta?.label ?? 'Unchanged'}
                        </span>
                        {row.kind === 'changed' && row.old && row.new ? (
                            <>
                                <del className="text-muted-foreground decoration-1">
                                    <span className="sr-only">Before: </span>
                                    <LineValue row={row.old} />
                                </del>
                                <ins className="no-underline">
                                    <span className="sr-only">After: </span>
                                    <LineValue row={row.new} />
                                </ins>
                            </>
                        ) : row.kind === 'removed' && row.old ? (
                            <del className="decoration-1">
                                <LineValue row={row.old} />
                            </del>
                        ) : row.new ? (
                            <LineValue row={row.new} />
                        ) : null}
                    </li>
                );
            })}
        </ul>
    );
}

/**
 * Field-by-field before/after list for an earmark amendment. Every state carries a text
 * label (Before/After, Added/Removed/Changed), never colour alone.
 */
export function AmendmentDiff({ changes, clusterLabel, className }: Props) {
    if (changes.length === 0) {
        return (
            <p className={cn('text-muted-foreground text-sm', className)}>
                No field changes.
            </p>
        );
    }

    return (
        <ol className={cn('grid gap-4', className)}>
            {changes.map((change) => (
                <li key={change.field} className="grid gap-1.5">
                    <h4 className="text-sm font-medium">{change.label}</h4>
                    {change.type === 'lines' ? (
                        <LinesDiff change={change} />
                    ) : (
                        <ScalarDiff
                            change={change}
                            clusterLabel={clusterLabel}
                        />
                    )}
                </li>
            ))}
        </ol>
    );
}
