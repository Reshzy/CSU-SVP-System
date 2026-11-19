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
    };
    approval: { approved_at: string; approved_by: string | null } | null;
    can: EarmarkAbilities;
};
