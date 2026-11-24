import { formatFundingSource } from '@/lib/earmark/funding-source';
import { fromCentavos, toCentavos } from '@/lib/earmark/money';
import { normalizeRows, sumCentavos } from '@/lib/earmark/ooe';
import type {
    AmendmentChange,
    EarmarkFormData,
    ObjectOfExpenditureRow,
} from '@/types/earmark';

export type LineDiffKind = 'added' | 'removed' | 'changed' | 'unchanged';

export type LineDiffRow = {
    kind: LineDiffKind;
    old: ObjectOfExpenditureRow | null;
    new: ObjectOfExpenditureRow | null;
};

function lineKey(row: ObjectOfExpenditureRow, index: number): string {
    return row.code !== null ? `code:${row.code}` : `line:${index}`;
}

function sameLine(
    a: ObjectOfExpenditureRow,
    b: ObjectOfExpenditureRow,
): boolean {
    return (
        a.code === b.code &&
        a.description === b.description &&
        toCentavos(a.amount) === toCentavos(b.amount) &&
        (a.amount === null) === (b.amount === null)
    );
}

/**
 * Pairs lines by account code (or by position when a line has no code) and marks each
 * as added, removed, changed or unchanged, in the order of the new lines.
 */
export function diffLines(
    oldRows: ObjectOfExpenditureRow[],
    newRows: ObjectOfExpenditureRow[],
): LineDiffRow[] {
    const before = normalizeRows(oldRows);
    const after = normalizeRows(newRows);
    const remaining = new Map(
        before.map((row, index) => [lineKey(row, index), row]),
    );
    const result: LineDiffRow[] = [];

    after.forEach((row, index) => {
        const key = lineKey(row, index);
        const match = remaining.get(key);

        if (match === undefined) {
            result.push({ kind: 'added', old: null, new: row });

            return;
        }

        remaining.delete(key);
        result.push({
            kind: sameLine(match, row) ? 'unchanged' : 'changed',
            old: match,
            new: row,
        });
    });

    for (const row of remaining.values()) {
        result.push({ kind: 'removed', old: row, new: null });
    }

    return result;
}

type AmendableData = Pick<
    EarmarkFormData,
    | 'fund_cluster_code'
    | 'fund_details'
    | 'legal_basis'
    | 'earmark_date_to'
    | 'earmark_programs_activities'
    | 'earmark_responsibility_center'
    | 'earmark_object_expenditures'
    | 'remarks'
>;

function clean(value: string | null | undefined): string | null {
    const trimmed = (value ?? '').trim();

    return trimmed === '' ? null : trimmed;
}

/** Approved total after an amendment: the line total when it is above zero (AmendEarmark rule). */
function resultingTotal(
    rows: ObjectOfExpenditureRow[],
    storedTotal: string,
): string {
    const lineTotal = sumCentavos(rows);

    return fromCentavos(lineTotal > 0 ? lineTotal : toCentavos(storedTotal));
}

/**
 * The unsaved amendment as the same change list the history shows, so the
 * review-changes sheet and the history use one renderer.
 */
export function pendingAmendmentChanges(
    saved: AmendableData,
    current: AmendableData,
    storedTotal: string,
): AmendmentChange[] {
    const changes: AmendmentChange[] = [];

    function scalar(
        field: string,
        label: string,
        before: string | null,
        after: string | null,
    ): void {
        if (clean(before) !== clean(after)) {
            changes.push({
                field,
                label,
                type: 'scalar',
                old: clean(before),
                new: clean(after),
            });
        }
    }

    const currentDetails = current.fund_cluster_code
        ? current.fund_details
        : null;

    scalar(
        'fund_cluster_code',
        'Fund cluster',
        saved.fund_cluster_code,
        current.fund_cluster_code,
    );
    scalar('fund_details', 'Fund details', saved.fund_details, currentDetails);
    scalar(
        'funding_source',
        'Printed fund',
        formatFundingSource(saved.fund_cluster_code, saved.fund_details),
        formatFundingSource(current.fund_cluster_code, currentDetails),
    );
    scalar(
        'legal_basis',
        'Legal basis',
        saved.legal_basis,
        current.legal_basis,
    );
    scalar(
        'earmark_date_to',
        'Valid until',
        saved.earmark_date_to,
        current.earmark_date_to,
    );
    scalar(
        'earmark_programs_activities',
        'Programs / projects / activities',
        saved.earmark_programs_activities,
        current.earmark_programs_activities,
    );
    scalar(
        'earmark_responsibility_center',
        'Responsibility center',
        saved.earmark_responsibility_center,
        current.earmark_responsibility_center,
    );

    const lines = diffLines(
        saved.earmark_object_expenditures,
        current.earmark_object_expenditures,
    );

    if (lines.some((line) => line.kind !== 'unchanged')) {
        changes.push({
            field: 'earmark_object_expenditures',
            label: 'Object of expenditures',
            type: 'lines',
            old: normalizeRows(saved.earmark_object_expenditures),
            new: normalizeRows(current.earmark_object_expenditures),
        });
    }

    scalar(
        'estimated_total',
        'Approved total',
        resultingTotal(saved.earmark_object_expenditures, storedTotal),
        resultingTotal(current.earmark_object_expenditures, storedTotal),
    );
    scalar('current_step_notes', 'Remarks', saved.remarks, current.remarks);

    return changes;
}
