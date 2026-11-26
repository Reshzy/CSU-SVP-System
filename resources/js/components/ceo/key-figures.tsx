import { Deferred } from '@inertiajs/react';
import type { ReactNode } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { Money } from '@/components/ui-shared/money';
import { formatDisplayDate } from '@/lib/earmark/dates';
import type { CeoEarmark } from '@/types/ceo';
import type {
    DepartmentBudgetSnapshot,
    Money as MoneyValue,
} from '@/types/earmark';

function Figure({
    label,
    children,
    hint,
}: {
    label: string;
    children: ReactNode;
    hint?: ReactNode;
}) {
    return (
        <div className="bg-card grid min-w-0 content-start gap-0.5 px-4 py-3">
            <dt className="text-muted-foreground text-xs">{label}</dt>
            <dd className="min-w-0 font-medium break-words">{children}</dd>
            {hint && (
                <dd className="text-muted-foreground text-xs break-words">
                    {hint}
                </dd>
            )}
        </div>
    );
}

/** The numbers the decision rests on, shown above everything else at every width. */
export function KeyFigures({
    amount,
    isPending,
    earmark,
    departmentBudget,
}: {
    amount: MoneyValue;
    isPending: boolean;
    earmark: CeoEarmark;
    departmentBudget: DepartmentBudgetSnapshot | undefined;
}) {
    return (
        <dl className="bg-border grid grid-cols-2 gap-px overflow-hidden rounded-lg border @3xl:grid-cols-4">
            <Figure label={isPending ? 'To approve' : 'Amount'}>
                <Money amount={amount} withSign className="text-lg" />
            </Figure>
            <Figure label="Fund" hint={earmark.procurement_type ?? undefined}>
                <span
                    className="line-clamp-2"
                    title={earmark.fund ?? undefined}
                >
                    {earmark.fund ?? '—'}
                </span>
            </Figure>
            <Figure label="Department available">
                <Deferred
                    data="departmentBudget"
                    fallback={<Skeleton className="mt-1 h-5 w-28" />}
                >
                    {departmentBudget === undefined ? (
                        <Skeleton className="mt-1 h-5 w-28" />
                    ) : departmentBudget.exists ? (
                        <Money amount={departmentBudget.available} withSign />
                    ) : (
                        <span className="text-muted-foreground font-normal">
                            No FY {departmentBudget.fiscal_year} allocation
                        </span>
                    )}
                </Deferred>
            </Figure>
            <Figure
                label="Earmark"
                hint={
                    earmark.earmark_date_to
                        ? `Valid until ${formatDisplayDate(earmark.earmark_date_to)}`
                        : undefined
                }
            >
                {earmark.earmark_id ?? '—'}
            </Figure>
        </dl>
    );
}
