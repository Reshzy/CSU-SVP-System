import { Link } from '@inertiajs/react';
import { ArrowLeft, Info, Lock } from 'lucide-react';
import { PrStatusBadge } from '@/components/pr-status-badge';
import { daysSince, formatDisplayDate } from '@/lib/earmark/dates';
import { index } from '@/routes/budget/purchase-requests';
import type { EarmarkWorkspaceProps } from '@/types/earmark';

/** Title, PR facts and the mode notice above the form. */
export function WorkspaceHeader({
    mode,
    purchaseRequest,
    approval,
    canAmend,
}: Pick<EarmarkWorkspaceProps, 'mode' | 'purchaseRequest' | 'approval'> & {
    canAmend: boolean;
}) {
    const isAmend = mode === 'amend';
    const daysInBudget = daysSince(purchaseRequest.status_updated_at);
    const closedLabel =
        purchaseRequest.status === 'cancelled' ? 'cancelled' : 'deferred';

    return (
        <header className="grid gap-3">
            <Link
                href={index({
                    query: { tab: isAmend ? 'earmarked' : 'pending' },
                })}
                className="text-muted-foreground hover:text-foreground focus-ring inline-flex w-fit items-center gap-1.5 rounded-sm text-sm"
            >
                <ArrowLeft className="size-4" aria-hidden />
                Earmarks
            </Link>
            <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
                <div className="grid min-w-0 gap-1">
                    <h1 className="text-xl font-semibold tracking-tight break-words">
                        {isAmend
                            ? `Earmark ${purchaseRequest.earmark_id}`
                            : purchaseRequest.pr_number}
                        {purchaseRequest.pr_title && (
                            <span className="text-muted-foreground font-normal">
                                {' '}
                                · {purchaseRequest.pr_title}
                            </span>
                        )}
                    </h1>
                    <p className="text-muted-foreground text-sm">
                        {[
                            isAmend ? purchaseRequest.pr_number : null,
                            purchaseRequest.department?.name,
                            purchaseRequest.requester?.name,
                            isAmend
                                ? approval &&
                                  `Approved ${formatDisplayDate(approval.approved_at)}${approval.approved_by ? ` by ${approval.approved_by}` : ''}`
                                : `In Budget for ${daysInBudget} ${daysInBudget === 1 ? 'day' : 'days'}`,
                        ]
                            .filter(Boolean)
                            .join(' · ')}
                    </p>
                </div>
                <div className="flex flex-col items-start gap-1 sm:items-end">
                    <PrStatusBadge status={purchaseRequest.status} />
                    {!isAmend && (
                        <span className="text-muted-foreground text-xs">
                            Earmark no. assigned on approval
                        </span>
                    )}
                </div>
            </div>
            {isAmend && canAmend && (
                <p className="flex items-start gap-2 rounded-md border border-amber-300/60 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                    <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
                    Changes are logged. The request&apos;s workflow status is
                    not affected.
                </p>
            )}
            {isAmend && !canAmend && (
                <p className="bg-muted text-muted-foreground flex items-start gap-2 rounded-md border px-3 py-2 text-sm">
                    <Lock className="mt-0.5 size-4 shrink-0" aria-hidden />
                    This request was {closedLabel}. Its earmark can&apos;t be
                    amended.
                </p>
            )}
        </header>
    );
}
