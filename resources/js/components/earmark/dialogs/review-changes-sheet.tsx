import { LoaderCircle } from 'lucide-react';
import { AmendmentDiff } from '@/components/earmark/diff/amendment-diff';
import { Button } from '@/components/ui/button';
import {
    Sheet,
    SheetContent,
    SheetDescription,
    SheetFooter,
    SheetHeader,
    SheetTitle,
} from '@/components/ui/sheet';
import type { AmendmentChange } from '@/types/earmark';

type Props = {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    changes: AmendmentChange[];
    reason: string;
    clusterLabel: (code: string) => string;
    processing: boolean;
    onConfirm: () => void;
    /** Close the sheet and take the officer to the reason field. */
    onEditReason: () => void;
};

/** Before/after list of the unsaved amendment; saving from here is the confirmation. */
export function ReviewChangesSheet({
    open,
    onOpenChange,
    changes,
    reason,
    clusterLabel,
    processing,
    onConfirm,
    onEditReason,
}: Props) {
    const trimmedReason = reason.trim();
    const reasonReady = trimmedReason.length >= 5;

    return (
        <Sheet open={open} onOpenChange={onOpenChange}>
            <SheetContent className="flex w-full flex-col sm:max-w-lg">
                <SheetHeader>
                    <SheetTitle>Review changes</SheetTitle>
                    <SheetDescription>
                        {changes.length}{' '}
                        {changes.length === 1 ? 'field' : 'fields'} will change.
                        The request&apos;s workflow status stays the same.
                    </SheetDescription>
                </SheetHeader>

                <div className="grid flex-1 content-start gap-6 overflow-y-auto px-4">
                    <AmendmentDiff
                        changes={changes}
                        clusterLabel={clusterLabel}
                    />

                    <section className="grid gap-1.5 rounded-md border p-3 text-sm">
                        <h4 className="font-medium">Reason for amendment</h4>
                        {reasonReady ? (
                            <p className="break-words">{trimmedReason}</p>
                        ) : (
                            <p className="text-destructive">
                                Add a reason of at least 5 characters before
                                saving.{' '}
                                <Button
                                    type="button"
                                    variant="link"
                                    size="sm"
                                    className="h-auto p-0"
                                    onClick={onEditReason}
                                >
                                    Add reason
                                </Button>
                            </p>
                        )}
                        <p className="text-muted-foreground text-xs">
                            Logged with this amendment. Not printed on the
                            earmark.
                        </p>
                    </section>
                </div>

                <SheetFooter className="flex-row justify-end gap-2 border-t">
                    <Button
                        type="button"
                        variant="outline"
                        onClick={() => onOpenChange(false)}
                    >
                        Keep editing
                    </Button>
                    <Button
                        type="button"
                        disabled={
                            !reasonReady || processing || changes.length === 0
                        }
                        onClick={onConfirm}
                    >
                        {processing && (
                            <LoaderCircle
                                className="animate-spin motion-reduce:animate-none"
                                aria-hidden
                            />
                        )}
                        {processing ? 'Saving…' : 'Save amendment'}
                    </Button>
                </SheetFooter>
            </SheetContent>
        </Sheet>
    );
}
