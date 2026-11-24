import { Check, ChevronRight, Copy } from 'lucide-react';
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
import {
    Table,
    TableBody,
    TableCell,
    TableFooter,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import { Money } from '@/components/ui-shared/money';
import { useClipboard } from '@/hooks/use-clipboard';
import { formatDisplayDate } from '@/lib/earmark/dates';
import { cn } from '@/lib/utils';
import type { EarmarkWorkspaceProps, PrItemRow } from '@/types/earmark';

type Request = EarmarkWorkspaceProps['purchaseRequest'];

function countItems(items: PrItemRow[]): number {
    return items.reduce(
        (count, item) =>
            count +
            (item.kind === 'lot' ? (item.children?.length ?? 0) || 1 : 1),
        0,
    );
}

function ItemRows({
    item,
    nested = false,
}: {
    item: PrItemRow;
    nested?: boolean;
}) {
    return (
        <>
            <TableRow
                className={cn(item.kind === 'lot' && 'bg-muted/40 font-medium')}
            >
                <TableCell
                    className={cn('whitespace-normal', nested && 'pl-8')}
                >
                    {item.name}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                    {item.quantity} {item.unit}
                </TableCell>
                <TableCell className="text-right">
                    <Money amount={item.unit_cost} />
                </TableCell>
                <TableCell className="text-right">
                    <Money amount={item.total_cost} />
                </TableCell>
            </TableRow>
            {item.children?.map((child) => (
                <ItemRows key={child.id} item={child} nested />
            ))}
        </>
    );
}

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
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Item</TableHead>
                                        <TableHead className="text-right">
                                            Qty
                                        </TableHead>
                                        <TableHead className="text-right">
                                            Unit cost
                                        </TableHead>
                                        <TableHead className="text-right">
                                            Total
                                        </TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {purchaseRequest.items.map((item) => (
                                        <ItemRows key={item.id} item={item} />
                                    ))}
                                </TableBody>
                                <TableFooter>
                                    <TableRow>
                                        <TableCell colSpan={3}>
                                            Items total
                                        </TableCell>
                                        <TableCell className="text-right">
                                            <Money
                                                amount={
                                                    purchaseRequest.items_total
                                                }
                                            />
                                        </TableCell>
                                    </TableRow>
                                </TableFooter>
                            </Table>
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
