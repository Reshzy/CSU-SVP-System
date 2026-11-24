import { toCentavos } from '@/lib/earmark/money';
import type { ObjectOfExpenditureRow } from '@/types/earmark';

/** A grid row: the wire row plus a client-only key for stable React keys and focus. */
export type OoeRow = ObjectOfExpenditureRow & { key: string };

let sequence = 0;

function rowKey(): string {
    sequence += 1;

    return `ooe-${Date.now().toString(36)}-${sequence}`;
}

export function newRow(values: Partial<ObjectOfExpenditureRow> = {}): OoeRow {
    return {
        key: rowKey(),
        code: null,
        description: null,
        amount: null,
        ...values,
    };
}

/** Rows from props, with keys, and always at least one visible row. */
export function withKeys(rows: ObjectOfExpenditureRow[]): OoeRow[] {
    return rows.length > 0 ? rows.map((row) => newRow(row)) : [newRow()];
}

export function stripKeys(rows: OoeRow[]): ObjectOfExpenditureRow[] {
    return rows.map((row) => ({
        code: row.code,
        description: row.description,
        amount: row.amount,
    }));
}

function blankToNull(value: string | null): string | null {
    const trimmed = (value ?? '').trim();

    return trimmed === '' ? null : trimmed;
}

export function isRowEmpty(row: ObjectOfExpenditureRow): boolean {
    return (
        blankToNull(row.code) === null &&
        blankToNull(row.description) === null &&
        blankToNull(row.amount) === null
    );
}

/** Mirror of the server normalizer: trimmed values, fully empty rows dropped. */
export function normalizeRows(
    rows: ObjectOfExpenditureRow[],
): ObjectOfExpenditureRow[] {
    return rows
        .map((row) => ({
            code: blankToNull(row.code),
            description: blankToNull(row.description),
            amount: blankToNull(row.amount),
        }))
        .filter((row) => !isRowEmpty(row));
}

export function hasAmounts(rows: ObjectOfExpenditureRow[]): boolean {
    return normalizeRows(rows).some((row) => row.amount !== null);
}

export function sumCentavos(rows: ObjectOfExpenditureRow[]): number {
    return normalizeRows(rows).reduce(
        (total, row) => total + toCentavos(row.amount),
        0,
    );
}

/** A line with an amount but neither code nor description prints without a label. */
export function isUnlabeled(row: ObjectOfExpenditureRow): boolean {
    return (
        blankToNull(row.amount) !== null &&
        blankToNull(row.code) === null &&
        blankToNull(row.description) === null
    );
}

export function moveRow<T>(rows: T[], from: number, to: number): T[] {
    if (to < 0 || to >= rows.length || from === to) {
        return rows;
    }

    const next = [...rows];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);

    return next;
}
