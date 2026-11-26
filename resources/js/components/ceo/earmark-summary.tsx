import { TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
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
import { formatDisplayDate } from '@/lib/earmark/dates';
import { formatPeso, toCentavos } from '@/lib/earmark/money';
import type { CeoEarmark } from '@/types/ceo';
import type { Money as MoneyValue } from '@/types/earmark';

function Fact({ label, children }: { label: string; children: ReactNode }) {
    return (
        <div className="grid min-w-0 gap-0.5">
            <dt className="text-muted-foreground text-xs">{label}</dt>
            <dd className="text-sm break-words">{children || '—'}</dd>
        </div>
    );
}

/** The earmark the Budget Office approved, read-only: facts, expenditure lines and remarks. */
export function EarmarkSummary({
    earmark,
    approvedTotal,
    itemsTotal,
}: {
    earmark: CeoEarmark;
    approvedTotal: MoneyValue;
    itemsTotal: MoneyValue;
}) {
    const difference = toCentavos(approvedTotal) - toCentavos(itemsTotal);
    const validity = earmark.earmark_date
        ? `${formatDisplayDate(earmark.earmark_date)} – ${formatDisplayDate(earmark.earmark_date_to)}`
        : earmark.earmark_date_to
          ? `Until ${formatDisplayDate(earmark.earmark_date_to)}`
          : null;

    return (
        <>
            <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
                <Fact label="Earmark no.">{earmark.earmark_id}</Fact>
                <Fact label="Fund">{earmark.fund}</Fact>
                <Fact label="Procurement type">{earmark.procurement_type}</Fact>
                <Fact label="Valid">{validity}</Fact>
                <Fact label="Legal basis">{earmark.legal_basis}</Fact>
                <Fact label="Programs / activities">
                    {earmark.programs_activities}
                </Fact>
                <Fact label="Responsibility center">
                    {earmark.responsibility_center}
                </Fact>
                <Fact label="Approved by Budget Office">
                    {earmark.approved_at &&
                        [
                            earmark.approved_by,
                            formatDisplayDate(earmark.approved_at),
                        ]
                            .filter(Boolean)
                            .join(' · ')}
                </Fact>
            </dl>

            <div className="grid gap-2">
                <h3 className="text-sm font-medium">Object of expenditures</h3>
                {earmark.lines.length === 0 ? (
                    <p className="text-muted-foreground rounded-md border p-3 text-sm">
                        No expenditure lines recorded.
                    </p>
                ) : (
                    <Table containerClassName="rounded-md border">
                        <TableHeader>
                            <TableRow>
                                <TableHead>Code</TableHead>
                                <TableHead>Description</TableHead>
                                <TableHead className="text-right">
                                    Amount
                                </TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {earmark.lines.map((line, position) => (
                                <TableRow key={position}>
                                    <TableCell className="font-mono text-xs">
                                        {line.code ?? '—'}
                                    </TableCell>
                                    <TableCell className="whitespace-normal">
                                        {line.description ?? '—'}
                                    </TableCell>
                                    <TableCell className="text-right">
                                        <Money amount={line.amount} />
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                        <TableFooter>
                            <TableRow>
                                <TableCell colSpan={2}>Total</TableCell>
                                <TableCell className="text-right">
                                    <Money amount={earmark.lines_total} />
                                </TableCell>
                            </TableRow>
                        </TableFooter>
                    </Table>
                )}
            </div>

            {difference !== 0 && (
                <p className="flex items-start gap-2 rounded-md border border-amber-300/60 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                    <TriangleAlert
                        className="mt-0.5 size-4 shrink-0"
                        aria-hidden
                    />
                    <span>
                        The earmarked amount is{' '}
                        {formatPeso(Math.abs(difference))}{' '}
                        {difference > 0 ? 'more' : 'less'} than the requested
                        items total ({formatPeso(toCentavos(itemsTotal))}).
                    </span>
                </p>
            )}

            {earmark.remarks && (
                <figure className="grid gap-1">
                    <figcaption className="text-sm font-medium">
                        Budget Office remarks
                    </figcaption>
                    <blockquote className="bg-muted/50 text-muted-foreground rounded-md border-l-2 px-3 py-2 text-sm whitespace-pre-line">
                        {earmark.remarks}
                    </blockquote>
                </figure>
            )}
        </>
    );
}
