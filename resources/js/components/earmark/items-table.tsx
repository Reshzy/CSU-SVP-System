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
import { cn } from '@/lib/utils';
import type { Money as MoneyValue, PrItemRow } from '@/types/earmark';

/** How many line items a request has, counting each lot's children (or the lot itself when empty). */
export function countItems(items: PrItemRow[]): number {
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

/** Read-only purchase request items: lots first with their children indented, then the total. */
export function ItemsTable({
    items,
    total,
    totalLabel = 'Items total',
}: {
    items: PrItemRow[];
    total: MoneyValue;
    totalLabel?: string;
}) {
    return (
        <Table>
            <TableHeader>
                <TableRow>
                    <TableHead>Item</TableHead>
                    <TableHead className="text-right">Qty</TableHead>
                    <TableHead className="text-right">Unit cost</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                </TableRow>
            </TableHeader>
            <TableBody>
                {items.length === 0 ? (
                    <TableRow>
                        <TableCell
                            colSpan={4}
                            className="text-muted-foreground text-center"
                        >
                            No items.
                        </TableCell>
                    </TableRow>
                ) : (
                    items.map((item) => <ItemRows key={item.id} item={item} />)
                )}
            </TableBody>
            <TableFooter>
                <TableRow>
                    <TableCell colSpan={3}>{totalLabel}</TableCell>
                    <TableCell className="text-right">
                        <Money amount={total} />
                    </TableCell>
                </TableRow>
            </TableFooter>
        </Table>
    );
}
