import type { TimelineActivity } from '@/components/pr-timeline';
import type { Paginated } from '@/types/pagination';

/** Decimal string with two places, e.g. "48200.00". Never a JS float on the wire. */
export type Money = string;

export type FundClusterCode = '01' | '05' | '06' | '07';

export type ProcurementType =
    | 'supplies_materials'
    | 'equipment'
    | 'infrastructure'
    | 'services'
    | 'consulting_services';

export type ObjectOfExpenditureRow = {
    code: string | null;
    description: string | null;
    amount: Money | null;
};

export type EarmarkFormData = {
    approved_budget_total: Money;
    earmark_date_to: string | null;
    fund_cluster_code: FundClusterCode | null;
    fund_details: string | null;
    procurement_type: ProcurementType | null;
    pr_title: string | null;
    legal_basis: string | null;
    earmark_programs_activities: string | null;
    earmark_responsibility_center: string | null;
    earmark_object_expenditures: ObjectOfExpenditureRow[];
    remarks: string | null;
};

export type PrItemRow = {
    id: number;
    kind: 'item' | 'lot' | 'lot_child';
    name: string;
    unit: string | null;
    quantity: number;
    unit_cost: Money;
    total_cost: Money;
    children?: PrItemRow[];
};

export type EarmarkAbilities = {
    approve: boolean;
    defer: boolean;
    saveDraft: boolean;
    amend: boolean;
    export: boolean;
};

export type CodeSuggestion = {
    code: string;
    description: string | null;
    uses: number;
};

/** Values used on earlier earmarks, most used first (deferred prop). */
export type EarmarkSuggestions = {
    codes: CodeSuggestion[];
    legalBases: string[];
    responsibilityCenters: string[];
    fundDetails: Record<FundClusterCode, string[]>;
};

/** The requesting department's budget for the PR's fiscal year (deferred prop). */
export type DepartmentBudgetSnapshot = {
    fiscal_year: number;
    exists: boolean;
    allocated: Money;
    utilized: Money;
    reserved: Money;
    committed: Money;
    available: Money;
    utilization_percent: number;
    this_pr_reserved_amount: Money;
};

/** Response of the earmark-preview endpoint: the document's cell values. */
export type EarmarkPreview = {
    cells: Record<string, string | number | null>;
    lines: { label: string; amount: number | null }[];
    warnings: string[];
};

export type EarmarkWorkspaceProps = {
    mode: 'review' | 'amend';
    purchaseRequest: {
        id: number;
        pr_number: string | null;
        pr_title: string | null;
        earmark_id: string | null;
        status: string;
        status_label: string;
        status_updated_at: string | null;
        created_at: string | null;
        purpose: string | null;
        procurement_type: ProcurementType | null;
        estimated_total: Money;
        items_total: Money;
        earmark_date: string | null;
        requester: { id: number; name: string } | null;
        department: { id: number; name: string } | null;
        items: PrItemRow[];
        draft_saved_at: string | null;
    };
    form: EarmarkFormData;
    options: {
        fundClusters: { value: FundClusterCode; label: string }[];
        fundDetailPresets: Record<FundClusterCode, string[]>;
        procurementTypes: { value: ProcurementType; label: string }[];
        earmarkStartDate: string;
        /** Informational only; the real number is assigned on approval. */
        nextEarmarkNumber: string | null;
    };
    suggestions?: EarmarkSuggestions;
    departmentBudget?: DepartmentBudgetSnapshot;
    activities?: TimelineActivity[];
    approval: { approved_at: string; approved_by: string | null } | null;
    /** Amend mode only; paginated by partial reload (`amendments_page`). */
    amendments?: Paginated<AmendmentEntry>;
    can: EarmarkAbilities;
};

export type ScalarChange = {
    field: string;
    label: string;
    type: 'scalar';
    old: string | null;
    new: string | null;
};

export type LinesChange = {
    field: 'earmark_object_expenditures';
    label: string;
    type: 'lines';
    old: ObjectOfExpenditureRow[];
    new: ObjectOfExpenditureRow[];
};

export type AmendmentChange = ScalarChange | LinesChange;

/** One logged amendment, as the history panel shows it. */
export type AmendmentEntry = {
    id: number;
    created_at: string | null;
    user: string | null;
    reason: string | null;
    changes: AmendmentChange[];
};
