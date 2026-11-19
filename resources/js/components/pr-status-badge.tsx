import {
    CheckCircle2,
    CircleDashed,
    Clock,
    type LucideIcon,
    XCircle,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';

type Tone = 'default' | 'secondary' | 'destructive' | 'outline';

const closedStatuses = ['rejected', 'cancelled'];
const doneStatuses = ['completed', 'delivered'];
const waitingStatuses = [
    'budget_office_review',
    'ceo_approval',
    'supply_office_review',
    'submitted',
];

/** Purchase request status as people read it ("Deferred" for rejected). */
export function prStatusLabel(status: string): string {
    if (status === 'rejected') {
        return 'Deferred';
    }

    const label = status.replaceAll('_', ' ');

    return label.charAt(0).toUpperCase() + label.slice(1);
}

function statusTone(status: string): { variant: Tone; icon: LucideIcon } {
    if (closedStatuses.includes(status)) {
        return { variant: 'destructive', icon: XCircle };
    }

    if (doneStatuses.includes(status)) {
        return { variant: 'outline', icon: CheckCircle2 };
    }

    if (waitingStatuses.includes(status)) {
        return { variant: 'secondary', icon: Clock };
    }

    return { variant: 'default', icon: CircleDashed };
}

/** One label, colour and icon per purchase request status, so state never relies on colour alone. */
export function PrStatusBadge({ status }: { status: string }) {
    const { variant, icon: Icon } = statusTone(status);

    return (
        <Badge variant={variant}>
            <Icon aria-hidden="true" />
            {prStatusLabel(status)}
        </Badge>
    );
}
