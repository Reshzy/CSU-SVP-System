import { CircleAlert, Expand, LoaderCircle } from 'lucide-react';
import { RailCard } from '@/components/earmark/rail/rail-card';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import type { EarmarkPreviewState } from '@/hooks/use-earmark-preview';
import { formatAmount, toCentavos } from '@/lib/earmark/money';
import { cn } from '@/lib/utils';
import type { EarmarkPreview } from '@/types/earmark';

const NUMBER_PENDING = 'EARMARK NO. (assigned on approval)';

function text(preview: EarmarkPreview, cell: string): string {
    const value = preview.cells[cell];

    return value === null || value === undefined ? '' : String(value);
}

/** The template's static prefixes are kept in the cell text; show only what was typed. */
function stripPrefix(value: string): string {
    return value.replace(/^[^:]*:\s*/, '');
}

function earmarkNumber(preview: EarmarkPreview, hasNumber: boolean): string {
    return hasNumber ? text(preview, 'A6') : NUMBER_PENDING;
}

function printedDate(preview: EarmarkPreview): string {
    const key = Object.keys(preview.cells).find(
        (cell) => cell.startsWith('B') && Number(cell.slice(1)) >= 27,
    );

    return key ? text(preview, key) : '';
}

function DocumentBody({
    preview,
    hasNumber,
    paper = false,
}: {
    preview: EarmarkPreview;
    hasNumber: boolean;
    paper?: boolean;
}) {
    const header: [string, string][] = [
        ['Fund', text(preview, 'B10')],
        ['Legal basis', text(preview, 'B11')],
        ['Requested by', text(preview, 'B12')],
        ['Remarks', text(preview, 'B13')],
        ['', text(preview, 'B14')],
        ['Programs / Projects / Activities', stripPrefix(text(preview, 'A16'))],
        ['Responsibility center', stripPrefix(text(preview, 'A17'))],
    ];

    return (
        <div
            className={cn(
                'grid gap-3 break-words',
                paper ? 'text-sm' : 'text-xs',
            )}
        >
            {paper && (
                <div className="text-center text-xs leading-tight">
                    <p>Republic of the Philippines</p>
                    <p className="font-semibold">Cagayan State University</p>
                    <p>Tuguegarao City</p>
                </div>
            )}
            <div className={cn(paper && 'text-center')}>
                <p className="font-semibold">
                    {earmarkNumber(preview, hasNumber)}
                </p>
                <p className="text-muted-foreground">{text(preview, 'A7')}</p>
            </div>
            <dl className="grid gap-1.5">
                {header.map(([label, value], index) => (
                    <div
                        key={index}
                        className={cn(
                            paper
                                ? 'grid grid-cols-[11rem_1fr] gap-2'
                                : 'grid gap-0.5',
                        )}
                    >
                        <dt className="text-muted-foreground">{label}</dt>
                        <dd
                            className={cn(
                                value === '' && 'text-muted-foreground',
                            )}
                        >
                            {value || '—'}
                        </dd>
                    </div>
                ))}
            </dl>
            <table className="w-full border-collapse">
                <thead>
                    <tr className="border-b">
                        <th className="py-1 text-left font-medium">
                            Object of Expenditures
                        </th>
                        <th className="py-1 text-right font-medium">Amount</th>
                    </tr>
                </thead>
                <tbody>
                    {preview.lines.map((line, index) => (
                        <tr
                            key={index}
                            className="border-b border-dashed last:border-0"
                        >
                            <td className="py-1 pr-2 align-top">
                                {line.label || '—'}
                            </td>
                            <td className="py-1 text-right align-top tabular-nums">
                                {line.amount === null
                                    ? ''
                                    : formatAmount(toCentavos(line.amount))}
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
            {paper && (
                <div className="text-muted-foreground flex justify-between gap-2 text-xs">
                    <span>STATUS : ACTIVE</span>
                    <span>Printed {printedDate(preview)}</span>
                </div>
            )}
        </div>
    );
}

/** Full paper-like rendering of the earmark from the values on screen. */
export function DocumentPreviewDialog({
    open,
    onOpenChange,
    state,
    hasNumber,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    state: EarmarkPreviewState;
    hasNumber: boolean;
}) {
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
                <DialogHeader>
                    <DialogTitle>Earmark preview</DialogTitle>
                    <DialogDescription>
                        From the values on screen, including unsaved changes.
                    </DialogDescription>
                </DialogHeader>
                {state.preview === null ? (
                    state.status === 'error' ? (
                        <PreviewProblem message="Couldn't load the preview." />
                    ) : (
                        <Skeleton className="h-64 w-full" />
                    )
                ) : (
                    <div className="rounded-sm border bg-white p-4 text-zinc-900 shadow-sm sm:p-8 dark:bg-zinc-50">
                        <DocumentBody
                            preview={state.preview}
                            hasNumber={hasNumber}
                            paper
                        />
                    </div>
                )}
                {state.status === 'invalid' && (
                    <PreviewProblem message="Some fields are invalid, so this shows the last valid values." />
                )}
            </DialogContent>
        </Dialog>
    );
}

/** Compact rendering of the earmark from the current (unsaved) values. */
export function DocumentPreviewCard({
    state,
    hasNumber,
    onExpand,
}: {
    state: EarmarkPreviewState;
    hasNumber: boolean;
    onExpand: () => void;
}) {
    const { preview, status } = state;

    return (
        <RailCard
            title="Document preview"
            action={
                <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="-my-1"
                    onClick={onExpand}
                >
                    <Expand aria-hidden /> Expand
                </Button>
            }
        >
            <div aria-live="polite" className="sr-only">
                {status === 'loading' ? 'Updating preview' : ''}
            </div>
            {preview === null ? (
                status === 'error' ? (
                    <PreviewProblem message="Couldn't load the preview. It retries when you edit the form." />
                ) : (
                    <div
                        className="grid gap-2"
                        aria-busy="true"
                        aria-label="Loading preview"
                    >
                        <Skeleton className="h-4 w-3/4" />
                        <Skeleton className="h-3 w-1/2" />
                        <Skeleton className="h-16 w-full" />
                    </div>
                )
            ) : (
                <div
                    className={cn(
                        'relative transition-opacity',
                        status === 'loading' && 'opacity-60',
                    )}
                >
                    {status === 'loading' && (
                        <LoaderCircle
                            className="text-muted-foreground absolute top-0 right-0 size-3.5 animate-spin motion-reduce:animate-none"
                            aria-hidden
                        />
                    )}
                    <DocumentBody preview={preview} hasNumber={hasNumber} />
                </div>
            )}
            {status === 'invalid' && (
                <PreviewProblem message="Fix the highlighted fields to refresh the preview." />
            )}
            {status === 'error' && preview !== null && (
                <PreviewProblem message="Couldn't refresh the preview. Showing the last version." />
            )}
            {preview?.warnings.map((warning) => (
                <PreviewProblem key={warning} message={warning} />
            ))}
        </RailCard>
    );
}

function PreviewProblem({ message }: { message: string }) {
    return (
        <p className="flex items-start gap-1.5 text-xs text-amber-700 dark:text-amber-400">
            <CircleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            {message}
        </p>
    );
}
