import { CheckCircle2, XCircle } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import type { CeoDecisionOutcome } from '@/types/ceo';

/** The CEO's own decision, with an icon so it never relies on colour alone. */
export function DecisionBadge({ decision }: { decision: CeoDecisionOutcome }) {
    return decision === 'approved' ? (
        <Badge variant="outline">
            <CheckCircle2 aria-hidden="true" />
            Approved
        </Badge>
    ) : (
        <Badge variant="destructive">
            <XCircle aria-hidden="true" />
            Deferred
        </Badge>
    );
}
