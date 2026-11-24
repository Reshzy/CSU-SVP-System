import { CircleCheck, Info, TriangleAlert } from 'lucide-react';
import { RailCard, RailRow } from '@/components/earmark/rail/rail-card';
import { Money } from '@/components/ui-shared/money';
import { formatPeso } from '@/lib/earmark/money';

export type Reconciliation = {
    lineTotal: number;
    approvedTotal: number;
    estimatedTotal: number;
    hasLineAmounts: boolean;
};

export type ReconciliationState = 'match' | 'differs' | 'no-lines';

export function reconciliationState(
    reconciliation: Reconciliation,
): ReconciliationState {
    if (!reconciliation.hasLineAmounts) {
        return 'no-lines';
    }

    return reconciliation.lineTotal === reconciliation.approvedTotal
        ? 'match'
        : 'differs';
}

/** The status line shared by the rail card and the compact summary bar. */
export function ReconciliationStatus({
    reconciliation,
    compact = false,
}: {
    reconciliation: Reconciliation;
    compact?: boolean;
}) {
    const state = reconciliationState(reconciliation);

    if (state === 'match') {
        return (
            <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-400">
                <CircleCheck className="size-4 shrink-0" aria-hidden />
                Totals match
            </span>
        );
    }

    if (state === 'differs') {
        const difference = Math.abs(
            reconciliation.approvedTotal - reconciliation.lineTotal,
        );

        return (
            <span className="inline-flex items-center gap-1.5 font-medium text-amber-700 dark:text-amber-400">
                <TriangleAlert className="size-4 shrink-0" aria-hidden />
                Differs by {formatPeso(difference)}
            </span>
        );
    }

    return (
        <span className="text-muted-foreground inline-flex items-start gap-1.5">
            <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
            {compact
                ? 'No line amounts'
                : 'No line amounts — the approved total prints on the first line.'}
        </span>
    );
}

/** The numbers that must agree before approval. Display only. */
export function ReconciliationCard({
    reconciliation,
    showApproved = true,
}: {
    reconciliation: Reconciliation;
    showApproved?: boolean;
}) {
    const difference =
        reconciliation.approvedTotal - reconciliation.estimatedTotal;

    return (
        <RailCard title="Reconciliation">
            <dl className="grid gap-2" aria-live="polite">
                <RailRow label="Object of expenditures">
                    <Money centavos={reconciliation.lineTotal} />
                </RailRow>
                {showApproved && (
                    <RailRow label="Approved total" emphasis>
                        <Money centavos={reconciliation.approvedTotal} />
                    </RailRow>
                )}
                <div className="border-y py-2">
                    <ReconciliationStatus reconciliation={reconciliation} />
                </div>
                <RailRow label="PR estimated total">
                    <Money centavos={reconciliation.estimatedTotal} />
                </RailRow>
                <RailRow label="Difference vs PR">
                    <Money centavos={difference} />
                </RailRow>
            </dl>
        </RailCard>
    );
}
