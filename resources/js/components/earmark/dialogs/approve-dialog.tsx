import { LoaderCircle } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import {
    AlertDialog,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { formatDisplayDate } from '@/lib/earmark/dates';
import { formatPeso } from '@/lib/earmark/money';

export type ApprovalSummary = {
    prNumber: string | null;
    department: string | null;
    approvedTotal: number;
    lineCount: number;
    fund: string | null;
    validFrom: string;
    validTo: string | null;
    nextEarmarkNumber: string | null;
};

function Row({ label, children }: { label: string; children: ReactNode }) {
    return (
        <div className="grid grid-cols-[9rem_1fr] gap-3">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="font-medium break-words">{children}</dd>
        </div>
    );
}

/** Final confirmation before the earmark number is minted and the CEO is notified. */
export function ApproveDialog({
    open,
    onOpenChange,
    summary,
    processing,
    onConfirm,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    summary: ApprovalSummary;
    processing: boolean;
    onConfirm: () => void;
}) {
    return (
        <AlertDialog
            open={open}
            onOpenChange={(next) => !processing && onOpenChange(next)}
        >
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>
                        Approve earmark and send to CEO
                    </AlertDialogTitle>
                    <AlertDialogDescription>
                        {summary.prNumber} ·{' '}
                        {summary.department ?? 'No department'}
                    </AlertDialogDescription>
                </AlertDialogHeader>

                <dl className="grid gap-2 text-sm">
                    <Row label="Approved total">
                        <span className="tabular-nums">
                            {formatPeso(summary.approvedTotal)}
                        </span>{' '}
                        <span className="text-muted-foreground font-normal">
                            ({summary.lineCount} expenditure{' '}
                            {summary.lineCount === 1 ? 'line' : 'lines'})
                        </span>
                    </Row>
                    <Row label="Fund">{summary.fund ?? '—'}</Row>
                    <Row label="Valid">
                        {formatDisplayDate(summary.validFrom)} –{' '}
                        {formatDisplayDate(summary.validTo)}
                    </Row>
                    <Row label="Earmark number">
                        assigned now
                        {summary.nextEarmarkNumber && (
                            <span className="text-muted-foreground font-normal">
                                {' '}
                                (next expected: {summary.nextEarmarkNumber})
                            </span>
                        )}
                    </Row>
                </dl>

                <div className="grid gap-1.5 text-sm">
                    <p className="font-medium">What happens next</p>
                    <ul className="text-muted-foreground list-disc space-y-1 pl-5">
                        <li>Status changes to CEO Approval</li>
                        <li>The CEO and the requester are notified</li>
                        <li>You can still amend the earmark later</li>
                    </ul>
                </div>

                <AlertDialogFooter>
                    <AlertDialogCancel disabled={processing}>
                        Cancel
                    </AlertDialogCancel>
                    <Button
                        type="button"
                        disabled={processing}
                        onClick={onConfirm}
                    >
                        {processing && (
                            <LoaderCircle
                                className="animate-spin motion-reduce:animate-none"
                                aria-hidden
                            />
                        )}
                        {processing ? 'Approving…' : 'Approve & send'}
                    </Button>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );
}
