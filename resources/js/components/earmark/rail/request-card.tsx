import { Check, ChevronRight, Copy } from 'lucide-react';
import { countItems, ItemsTable } from '@/components/earmark/items-table';
import { RailCard, RailRow } from '@/components/earmark/rail/rail-card';
import { PrTimeline } from '@/components/pr-timeline';
import type { TimelineActivity } from '@/components/pr-timeline';
import { Button } from '@/components/ui/button';
import {
    Sheet,
    SheetContent,
    SheetDescription,
    SheetHeader,
    SheetTitle,
    SheetTrigger,
} from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { useClipboard } from '@/hooks/use-clipboard';
import { formatDisplayDate } from '@/lib/earmark/dates';
import type { EarmarkWorkspaceProps } from '@/types/earmark';

type Request = EarmarkWorkspaceProps['purchaseRequest'];

function SheetLink({ label }: { label: string }) {
    return (
        <SheetTrigger asChild>
            <Button
                type="button"
                variant="ghost"
                size="sm"
                className="-mx-2 justify-between"
            >
                {label}
                <ChevronRight aria-hidden />
            </Button>
        </SheetTrigger>
    );
}

/** PR facts for the officer: purpose, people, items and activity. */
export function RequestCard({
    purchaseRequest,
    activities,
}: {
    purchaseRequest: Request;
    activities: TimelineActivity[] | undefined;
}) {
    const [copied, copy] = useClipboard();
    const purpose = purchaseRequest.purpose ?? '';
    const itemCount = countItems(purchaseRequest.items);

    return (
        <RailCard title="Request">
            <div className="grid gap-1">
                <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">Purpose</span>
                    {purpose !== '' && (
                        <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="size-7"
                            aria-label={
                                copied === purpose
                                    ? 'Purpose copied'
                                    : 'Copy purpose'
                            }
                            onClick={() => void copy(purpose)}
                        >
                            {copied === purpose ? <Check /> : <Copy />}
                        </Button>
                    )}
                </div>
                <p className="line-clamp-4 break-words" title={purpose}>
                    {purpose || '—'}
                </p>
            </div>
            <dl className="grid gap-2">
                <RailRow label="Requester">
                    {purchaseRequest.requester?.name ?? '—'}
                </RailRow>
                <RailRow label="Department">
                    {purchaseRequest.department?.name ?? '—'}
                </RailRow>
                <RailRow label="Created">
                    {formatDisplayDate(purchaseRequest.created_at)}
                </RailRow>
            </dl>
            <div className="grid border-t pt-2">
                <Sheet>
                    <SheetLink label={`Items (${itemCount})`} />
                    <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
                        <SheetHeader>
                            <SheetTitle>
                                Items · {purchaseRequest.pr_number}
                            </SheetTitle>
                            <SheetDescription>
                                As requested. Read-only.
                            </SheetDescription>
                        </SheetHeader>
                        <div className="px-4 pb-4">
                            <ItemsTable
                                items={purchaseRequest.items}
                                total={purchaseRequest.items_total}
                            />
                        </div>
                    </SheetContent>
                </Sheet>
                <Sheet>
                    <SheetLink label="Activity" />
                    <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
                        <SheetHeader>
                            <SheetTitle>
                                Activity · {purchaseRequest.pr_number}
                            </SheetTitle>
                            <SheetDescription>Newest first.</SheetDescription>
                        </SheetHeader>
                        <div className="px-4 pb-4">
                            {activities === undefined ? (
                                <div
                                    className="grid gap-3"
                                    aria-busy="true"
                                    aria-label="Loading activity"
                                >
                                    {[0, 1, 2].map((row) => (
                                        <Skeleton
                                            key={row}
                                            className="h-12 w-full"
                                        />
                                    ))}
                                </div>
                            ) : (
                                <PrTimeline activities={activities} />
                            )}
                        </div>
                    </SheetContent>
                </Sheet>
            </div>
        </RailCard>
    );
}
