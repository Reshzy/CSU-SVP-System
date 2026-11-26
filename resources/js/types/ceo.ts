import type { TimelineActivity } from '@/components/pr-timeline';
import type {
    DepartmentBudgetSnapshot,
    Money,
    ObjectOfExpenditureRow,
    PrItemRow,
} from '@/types/earmark';

export type CeoDecisionOutcome = 'approved' | 'deferred';

/** One row of the CEO queue, either tab. */
type CeoQueueRow = {
    id: number;
    pr_number: string | null;
    pr_title: string | null;
    purpose: string | null;
    status: string;
    earmark_id: string | null;
    estimated_total: Money;
    requester: string | null;
    department: string | null;
};

export type CeoPendingRow = CeoQueueRow & {
    age_days: number;
    is_overdue: boolean;
};

export type CeoDecidedRow = CeoQueueRow & {
    decision: CeoDecisionOutcome;
    decided_at: string | null;
    decided_by: string | null;
    resolution_number: string | null;
};

export type CeoDocument = {
    id: number;
    title: string;
    document_type: string;
    file_name: string;
    file_size: number | null;
    created_at: string | null;
    url: string;
};

export type CeoEarmark = {
    earmark_id: string | null;
    earmark_date: string | null;
    earmark_date_to: string | null;
    fund: string | null;
    procurement_type: string | null;
    legal_basis: string | null;
    programs_activities: string | null;
    responsibility_center: string | null;
    lines: ObjectOfExpenditureRow[];
    lines_total: Money;
    remarks: string | null;
    approved_at: string | null;
    approved_by: string | null;
};

export type CeoDecision = {
    outcome: CeoDecisionOutcome;
    decided_at: string | null;
    decided_by: string | null;
    reason: string | null;
    resolution_number: string | null;
    resolution_url: string | null;
};

export type CeoReviewRequest = {
    id: number;
    pr_number: string | null;
    pr_title: string | null;
    status: string;
    status_label: string;
    status_updated_at: string | null;
    created_at: string | null;
    submitted_at: string | null;
    date_needed: string | null;
    purpose: string | null;
    justification: string | null;
    estimated_total: Money;
    items_total: Money;
    requester: { id: number; name: string } | null;
    department: { id: number; name: string } | null;
    items: PrItemRow[];
    documents: CeoDocument[];
};

export type CeoReviewProps = {
    purchaseRequest: CeoReviewRequest;
    earmark: CeoEarmark;
    /** Null while the request waits for the CEO. */
    decision: CeoDecision | null;
    /** Informational only; the real number is assigned on approval. */
    nextResolutionNumber: string | null;
    can: { decide: boolean };
    /** Deferred props. */
    departmentBudget?: DepartmentBudgetSnapshot;
    activities?: TimelineActivity[];
};
