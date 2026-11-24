import { TriangleAlert } from 'lucide-react';
import { RailCard, RailRow } from '@/components/earmark/rail/rail-card';
import { Skeleton } from '@/components/ui/skeleton';
import { Money } from '@/components/ui-shared/money';
import { formatPeso, toCentavos } from '@/lib/earmark/money';
import type { DepartmentBudgetSnapshot } from '@/types/earmark';

export function DepartmentBudgetSkeleton() {
    return (
        <RailCard title="Department budget">
            <div
                className="grid gap-2"
                aria-busy="true"
                aria-label="Loading department budget"
            >
                {[0, 1, 2].map((row) => (
                    <div key={row} className="flex justify-between gap-3">
                        <Skeleton className="h-4 w-20" />
                        <Skeleton className="h-4 w-24" />
                    </div>
                ))}
                <Skeleton className="mt-1 h-2 w-full" />
            </div>
        </RailCard>
    );
}

/** Read-only view of the department's fiscal-year budget. Never blocks approval. */
export function DepartmentBudgetCard({
    budget,
    approvedTotal,
    estimatedTotal,
}: {
    budget: DepartmentBudgetSnapshot;
    approvedTotal: number;
    estimatedTotal: number;
}) {
    const title = `Department budget FY ${budget.fiscal_year}`;

    if (!budget.exists) {
        return (
            <RailCard title={title}>
                <p className="text-muted-foreground">
                    No FY {budget.fiscal_year} allocation recorded for this
                    department.
                </p>
            </RailCard>
        );
    }

    const percent = Math.min(100, Math.max(0, budget.utilization_percent));
    const excess = approvedTotal - estimatedTotal;
    const exceedsAvailable =
        excess > 0 && excess > toCentavos(budget.available);

    return (
        <RailCard title={title}>
            <dl className="grid gap-2">
                <RailRow label="Allocated">
                    <Money amount={budget.allocated} />
                </RailRow>
                <RailRow label="Committed">
                    <Money amount={budget.committed} />
                </RailRow>
                <RailRow label="Available" emphasis>
                    <Money amount={budget.available} />
                </RailRow>
            </dl>
            <div className="grid gap-1">
                <div
                    role="progressbar"
                    aria-label="Budget used"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={percent}
                    className="bg-muted h-2 overflow-hidden rounded-full"
                >
                    <div
                        className="bg-primary h-full rounded-full"
                        style={{ width: `${percent}%` }}
                    />
                </div>
                <p className="text-muted-foreground text-xs tabular-nums">
                    {budget.utilization_percent.toLocaleString('en-PH')} % used
                </p>
            </div>
            <p className="text-muted-foreground text-xs">
                This PR&apos;s amount (
                {formatPeso(toCentavos(budget.this_pr_reserved_amount))}) is
                already included in Committed.
            </p>
            {exceedsAvailable && (
                <p className="flex items-start gap-1.5 text-xs text-amber-700 dark:text-amber-400">
                    <TriangleAlert
                        className="mt-0.5 size-3.5 shrink-0"
                        aria-hidden
                    />
                    The approved total is {formatPeso(excess)} above the PR
                    total, more than the department has available.
                </p>
            )}
        </RailCard>
    );
}
