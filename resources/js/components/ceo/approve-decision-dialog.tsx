import { LoaderCircle } from 'lucide-react';
import type { ReactNode } from 'react';
import {
    AlertDialog,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Money } from '@/components/ui-shared/money';
import type { Money as MoneyValue } from '@/types/earmark';

export type ApproveDecisionSummary = {
    prNumber: string | null;
    department: string | null;
    amount: MoneyValue;
    earmarkId: string | null;
    fund: string | null;
    nextResolutionNumber: string | null;
};

function Row({ label, children }: { label: string; children: ReactNode }) {
    return (
        <div className="grid grid-cols-[9rem_1fr] gap-3">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="font-medium break-words">{children}</dd>
        </div>
    );
}

/** Final confirmation before the BAC resolution is minted and the request leaves the CEO. */
export function ApproveDecisionDialog({
    open,
    onOpenChange,
    summary,
    processing,
    onConfirm,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    summary: ApproveDecisionSummary;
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
                    <AlertDialogTitle>Approve and send to BAC</AlertDialogTitle>
                    <AlertDialogDescription>
                        {summary.prNumber} ·{' '}
                        {summary.department ?? 'No department'}
                    </AlertDialogDescription>
                </AlertDialogHeader>

                <dl className="grid gap-2 text-sm">
                    <Row label="Amount">
                        <Money amount={summary.amount} withSign />
                    </Row>
                    <Row label="Earmark">{summary.earmarkId ?? '—'}</Row>
                    <Row label="Fund">{summary.fund ?? '—'}</Row>
                    <Row label="Resolution number">
                        assigned now
                        {summary.nextResolutionNumber && (
                            <span className="text-muted-foreground font-normal">
                                {' '}
                                (next expected: {summary.nextResolutionNumber})
                            </span>
                        )}
                    </Row>
                </dl>

                <div className="grid gap-1.5 text-sm">
                    <p className="font-medium">What happens next</p>
                    <ul className="text-muted-foreground list-disc space-y-1 pl-5">
                        <li>Status changes to BAC evaluation</li>
                        <li>The BAC resolution is generated</li>
                        <li>
                            The BAC Secretariat and the requester are notified
                        </li>
                        <li>This can&apos;t be undone here</li>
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
