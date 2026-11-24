/** Workspace sections in task order. */
export type SectionKey = 'funding' | 'ooe' | 'details' | 'decision';

const FIELDS: Record<string, { label: string; section: SectionKey }> = {
    fund_cluster_code: { label: 'Fund cluster', section: 'funding' },
    fund_details: { label: 'Fund details', section: 'funding' },
    procurement_type: { label: 'Procurement type', section: 'funding' },
    earmark_object_expenditures: {
        label: 'Object of expenditures',
        section: 'ooe',
    },
    approved_budget_total: { label: 'Approved total', section: 'ooe' },
    earmark_date_to: { label: 'Valid until', section: 'details' },
    legal_basis: { label: 'Legal basis', section: 'details' },
    earmark_programs_activities: {
        label: 'Programs / projects / activities',
        section: 'details',
    },
    earmark_responsibility_center: {
        label: 'Responsibility center',
        section: 'details',
    },
    pr_title: { label: 'Title on earmark', section: 'details' },
    remarks: { label: 'Remarks', section: 'decision' },
    amendment_reason: { label: 'Reason for amendment', section: 'decision' },
};

/** Field order for the error summary (matches the form). */
export const FIELD_ORDER = Object.keys(FIELDS);

const LINE_PATTERN =
    /^earmark_object_expenditures\.(\d+)\.(code|description|amount)$/;

/** DOM id of the input behind an error key; grid cells are `ooe-{index}-{field}`. */
export function fieldElementId(errorKey: string): string {
    const line = LINE_PATTERN.exec(errorKey);

    return line ? `ooe-${line[1]}-${line[2]}` : errorKey;
}

export function fieldLabel(errorKey: string): string {
    const line = LINE_PATTERN.exec(errorKey);

    if (line) {
        return `Line ${Number(line[1]) + 1} ${line[2]}`;
    }

    return FIELDS[errorKey]?.label ?? errorKey.replaceAll('_', ' ');
}

export function sectionOf(errorKey: string): SectionKey {
    return FIELDS[errorKey.split('.')[0]]?.section ?? 'decision';
}

/** Sort key so errors list in form order and grid lines in line order. */
export function fieldOrder(errorKey: string): number {
    const [field, line] = errorKey.split('.');
    const position = FIELD_ORDER.indexOf(field);

    return (position === -1 ? 99 : position) * 1000 + Number(line ?? 0);
}
