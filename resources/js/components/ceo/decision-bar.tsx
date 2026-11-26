import { ArrowRight } from 'lucide-react';
import { StatusText } from '@/components/earmark/action-bar';
import { Button } from '@/components/ui/button';
import { StickyActionBar } from '@/components/ui-shared/sticky-action-bar';

/** The CEO's two outcomes; each opens its own confirmation, nothing is decided from here directly. */
export function DecisionBar({
    status,
    processing,
    onDefer,
    onApprove,
}: {
    status: string;
    processing: boolean;
    onDefer: () => void;
    onApprove: () => void;
}) {
    return (
        <StickyActionBar label="Decision">
            <div className="min-w-0 flex-1">
                <StatusText>{status}</StatusText>
            </div>
            <Button
                type="button"
                variant="outline"
                className="border-destructive/50 text-destructive hover:border-destructive hover:bg-destructive hover:text-white"
                disabled={processing}
                onClick={onDefer}
            >
                Defer…
            </Button>
            <Button type="button" disabled={processing} onClick={onApprove}>
                <span className="hidden sm:inline">
                    Approve &amp; send to BAC
                </span>
                <span className="sm:hidden">Approve</span>
                <ArrowRight aria-hidden />
            </Button>
        </StickyActionBar>
    );
}
