import { Button } from '@/components/ui/button';
import {
    AlertDialog,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@/components/ui/alert-dialog';

/** Shown when the officer navigates away with unsaved changes. */
export function LeaveGuardDialog({
    open,
    onStay,
    onLeave,
    onSaveAndLeave,
}: {
    open: boolean;
    onStay: () => void;
    onLeave: () => void;
    /** Omitted when drafts cannot be saved (amend mode). */
    onSaveAndLeave?: () => void;
}) {
    return (
        <AlertDialog open={open} onOpenChange={(next) => !next && onStay()}>
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>Leave without saving?</AlertDialogTitle>
                    <AlertDialogDescription>
                        Your changes to this earmark will be lost.
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <Button type="button" variant="ghost" onClick={onLeave}>
                        Leave
                    </Button>
                    {onSaveAndLeave && (
                        <Button
                            type="button"
                            variant="outline"
                            onClick={onSaveAndLeave}
                        >
                            Save draft and leave
                        </Button>
                    )}
                    <Button type="button" autoFocus onClick={onStay}>
                        Stay
                    </Button>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );
}
