import { router } from '@inertiajs/react';
import { ChevronDown } from 'lucide-react';
import { useState } from 'react';
import { AmendmentDiff } from '@/components/earmark/diff/amendment-diff';
import { Button } from '@/components/ui/button';
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from '@/components/ui/collapsible';
import { formatDisplayDateTime } from '@/lib/earmark/dates';
import type { AmendmentEntry } from '@/types/earmark';
import type { Paginated } from '@/types/pagination';

type Props = {
    amendments: Paginated<AmendmentEntry>;
    clusterLabel: (code: string) => string;
};

function Entry({
    entry,
    clusterLabel,
    defaultOpen,
}: {
    entry: AmendmentEntry;
    clusterLabel: (code: string) => string;
    defaultOpen: boolean;
}) {
    const fields = entry.changes.length;

    return (
        <Collapsible defaultOpen={defaultOpen} asChild>
            <li className="grid gap-2 rounded-lg border p-3">
                <CollapsibleTrigger className="focus-ring group flex w-full items-start justify-between gap-2 rounded-sm text-left">
                    <span className="grid gap-0.5">
                        <span className="text-sm font-medium">
                            {fields} {fields === 1 ? 'field' : 'fields'} changed
                        </span>
                        <span className="text-muted-foreground text-xs">
                            {formatDisplayDateTime(entry.created_at)}
                            {entry.user ? ` · ${entry.user}` : ''}
                        </span>
                    </span>
                    <ChevronDown
                        className="text-muted-foreground mt-0.5 size-4 shrink-0 transition-transform group-data-[state=open]:rotate-180 motion-reduce:transition-none"
                        aria-hidden
                    />
                </CollapsibleTrigger>
                {entry.reason && (
                    <p className="text-sm break-words">
                        <span className="text-muted-foreground">Reason: </span>
                        {entry.reason}
                    </p>
                )}
                <CollapsibleContent>
                    <AmendmentDiff
                        changes={entry.changes}
                        clusterLabel={clusterLabel}
                        className="border-t pt-3"
                    />
                </CollapsibleContent>
            </li>
        </Collapsible>
    );
}

/** Amendment history, newest first, paginated with a partial reload. */
export function HistoryPanel({ amendments, clusterLabel }: Props) {
    const [loading, setLoading] = useState(false);

    function goTo(page: number): void {
        router.reload({
            only: ['amendments'],
            data: { amendments_page: page },
            onStart: () => setLoading(true),
            onFinish: () => setLoading(false),
        });
    }

    if (amendments.total === 0) {
        return (
            <p className="text-muted-foreground rounded-lg border p-4 text-sm">
                No amendments yet. Saved amendments appear here with what
                changed and why.
            </p>
        );
    }

    return (
        <div className="grid gap-3" aria-busy={loading}>
            <ol className={loading ? 'grid gap-2 opacity-60' : 'grid gap-2'}>
                {amendments.data.map((entry, index) => (
                    <Entry
                        key={entry.id}
                        entry={entry}
                        clusterLabel={clusterLabel}
                        defaultOpen={
                            amendments.current_page === 1 && index === 0
                        }
                    />
                ))}
            </ol>
            {amendments.last_page > 1 && (
                <nav
                    aria-label="Amendment history pages"
                    className="flex items-center justify-between gap-2 text-sm"
                >
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={loading || amendments.current_page <= 1}
                        onClick={() => goTo(amendments.current_page - 1)}
                    >
                        Newer
                    </Button>
                    <span className="text-muted-foreground tabular-nums">
                        Page {amendments.current_page} of {amendments.last_page}
                    </span>
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={
                            loading ||
                            amendments.current_page >= amendments.last_page
                        }
                        onClick={() => goTo(amendments.current_page + 1)}
                    >
                        Older
                    </Button>
                </nav>
            )}
        </div>
    );
}
