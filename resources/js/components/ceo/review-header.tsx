import { Link } from '@inertiajs/react';
import { ArrowLeft } from 'lucide-react';
import { PrStatusBadge } from '@/components/pr-status-badge';
import { daysSince, formatDisplayDate } from '@/lib/earmark/dates';
import { index } from '@/routes/ceo/purchase-requests';
import type { CeoDecision, CeoReviewRequest } from '@/types/ceo';

/** "Arrived today", "Waiting 1 day", "Waiting 4 days". */
export function waitingLabel(days: number): string {
    if (days === 0) {
        return 'Arrived today';
    }

    return `Waiting ${days} ${days === 1 ? 'day' : 'days'}`;
}

/** Title, request facts and status above the CEO review. */
export function ReviewHeader({
    purchaseRequest,
    decision,
    isPending,
}: {
    purchaseRequest: CeoReviewRequest;
    decision: CeoDecision | null;
    isPending: boolean;
}) {
    const daysWaiting = daysSince(purchaseRequest.status_updated_at);

    return (
        <header className="grid gap-3">
            <Link
                href={index({
                    query: { tab: isPending ? 'pending' : 'decided' },
                })}
                className="text-muted-foreground hover:text-foreground focus-ring inline-flex w-fit items-center gap-1.5 rounded-sm text-sm"
            >
                <ArrowLeft className="size-4" aria-hidden />
                PR approvals
            </Link>
            <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
                <div className="grid min-w-0 gap-1">
                    <h1 className="text-xl font-semibold tracking-tight break-words">
                        {purchaseRequest.pr_number ??
                            `Purchase request #${purchaseRequest.id}`}
                        {purchaseRequest.pr_title && (
                            <span className="text-muted-foreground font-normal">
                                {' '}
                                · {purchaseRequest.pr_title}
                            </span>
                        )}
                    </h1>
                    <p className="text-muted-foreground text-sm">
                        {[
                            purchaseRequest.department?.name,
                            purchaseRequest.requester?.name,
                            isPending
                                ? waitingLabel(daysWaiting)
                                : decision?.decided_at &&
                                  `Decided ${formatDisplayDate(decision.decided_at)}`,
                        ]
                            .filter(Boolean)
                            .join(' · ')}
                    </p>
                </div>
                <PrStatusBadge status={purchaseRequest.status} />
            </div>
        </header>
    );
}
