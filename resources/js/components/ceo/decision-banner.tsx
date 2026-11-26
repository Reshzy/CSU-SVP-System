import { CheckCircle2, ExternalLink, XCircle } from 'lucide-react';
import { formatDisplayDate } from '@/lib/earmark/dates';
import type { CeoDecision } from '@/types/ceo';

function when(decision: CeoDecision): string {
    return [
        decision.decided_at && `on ${formatDisplayDate(decision.decided_at)}`,
        decision.decided_by && `by ${decision.decided_by}`,
    ]
        .filter(Boolean)
        .join(' ');
}

/** What the CEO decided, shown in place of the action bar once the request has left CEO approval. */
export function DecisionBanner({ decision }: { decision: CeoDecision }) {
    if (decision.outcome === 'approved') {
        return (
            <div
                role="status"
                className="flex items-start gap-2.5 rounded-md border border-emerald-300/60 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200"
            >
                <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden />
                <div className="grid gap-1">
                    <p className="font-medium">
                        Approved for BAC evaluation {when(decision)}
                    </p>
                    {decision.resolution_number && (
                        <p>
                            Resolution {decision.resolution_number}
                            {decision.resolution_url && (
                                <>
                                    {' · '}
                                    <a
                                        href={decision.resolution_url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="focus-ring inline-flex items-center gap-1 rounded-sm font-medium underline underline-offset-4"
                                    >
                                        View resolution
                                        <ExternalLink
                                            className="size-3.5"
                                            aria-hidden
                                        />
                                        <span className="sr-only">
                                            (opens in a new tab)
                                        </span>
                                    </a>
                                </>
                            )}
                        </p>
                    )}
                </div>
            </div>
        );
    }

    return (
        <div
            role="status"
            className="border-destructive/30 bg-destructive/5 flex items-start gap-2.5 rounded-md border px-4 py-3 text-sm"
        >
            <XCircle
                className="text-destructive mt-0.5 size-4 shrink-0"
                aria-hidden
            />
            <div className="grid gap-1">
                <p className="font-medium">Deferred {when(decision)}</p>
                {decision.reason && (
                    <p className="text-muted-foreground whitespace-pre-line">
                        {decision.reason}
                    </p>
                )}
            </div>
        </div>
    );
}
