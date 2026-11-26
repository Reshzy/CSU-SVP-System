import { useForm } from '@inertiajs/react';
import { CircleCheck, LoaderCircle } from 'lucide-react';
import InputError from '@/components/input-error';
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
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { formatPeso, toCentavos } from '@/lib/earmark/money';
import { cn } from '@/lib/utils';
import { update } from '@/routes/ceo/purchase-requests';
import type { Money } from '@/types/earmark';

const MIN_REASON = 10;

/** Defers (rejects) the request at CEO approval; the requester is notified and the reservation released. */
export function DeferDecisionDialog({
    open,
    onOpenChange,
    purchaseRequestId,
    releasedAmount,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    purchaseRequestId: number;
    /** What the observer releases: the items total. */
    releasedAmount: Money;
}) {
    const form = useForm({ decision: 'reject', rejection_reason: '' });
    const reasonLength = form.data.rejection_reason.trim().length;
    const reasonReady = reasonLength >= MIN_REASON;

    return (
        <AlertDialog
            open={open}
            onOpenChange={(next) => !form.processing && onOpenChange(next)}
        >
            <AlertDialogContent>
                <form
                    className="grid gap-5"
                    onSubmit={(event) => {
                        event.preventDefault();

                        if (reasonReady) {
                            form.post(update.url(purchaseRequestId));
                        }
                    }}
                >
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            Defer this purchase request?
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                            The requester is notified with your reason and the
                            department&apos;s reserved budget (
                            {formatPeso(toCentavos(releasedAmount))}) is
                            released. This can&apos;t be undone here.
                        </AlertDialogDescription>
                    </AlertDialogHeader>

                    <div className="grid gap-2">
                        <Label htmlFor="rejection_reason">
                            Reason for deferral
                            <span className="text-destructive" aria-hidden>
                                *
                            </span>
                        </Label>
                        <Textarea
                            id="rejection_reason"
                            autoFocus
                            className="min-h-24"
                            disabled={form.processing}
                            value={form.data.rejection_reason}
                            aria-invalid={Boolean(form.errors.rejection_reason)}
                            aria-describedby="rejection_reason-count rejection_reason-error"
                            onChange={(event) =>
                                form.setData(
                                    'rejection_reason',
                                    event.target.value,
                                )
                            }
                        />
                        <p
                            id="rejection_reason-count"
                            className={cn(
                                'flex items-center gap-1 text-xs tabular-nums',
                                reasonReady
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : 'text-muted-foreground',
                            )}
                        >
                            {reasonReady && (
                                <CircleCheck className="size-3.5" aria-hidden />
                            )}
                            At least {MIN_REASON} characters ·{' '}
                            {Math.min(reasonLength, MIN_REASON)} / {MIN_REASON}
                        </p>
                        <InputError
                            id="rejection_reason-error"
                            message={form.errors.rejection_reason}
                        />
                    </div>

                    <AlertDialogFooter>
                        <AlertDialogCancel
                            type="button"
                            disabled={form.processing}
                        >
                            Cancel
                        </AlertDialogCancel>
                        <Button
                            type="submit"
                            variant="destructive"
                            disabled={!reasonReady || form.processing}
                        >
                            {form.processing && (
                                <LoaderCircle
                                    className="animate-spin motion-reduce:animate-none"
                                    aria-hidden
                                />
                            )}
                            {form.processing ? 'Deferring…' : 'Defer request'}
                        </Button>
                    </AlertDialogFooter>
                </form>
            </AlertDialogContent>
        </AlertDialog>
    );
}
