import type { Column } from '@tanstack/react-table';
import { describe, expect, it } from 'vite-plus/test';
import type { DataTableFeatures } from './features';
import { computeColumnLayout } from './utils';

type StubColumn = { id: string; size: number; fill?: boolean };

function stubColumns(
    definitions: StubColumn[],
): Column<DataTableFeatures, Record<string, unknown>, unknown>[] {
    return definitions.map(({ id, size, fill }) => ({
        id,
        getSize: () => size,
        getIsPinned: () => false,
        columnDef: { meta: fill ? { fill: true } : undefined },
    })) as unknown as Column<
        DataTableFeatures,
        Record<string, unknown>,
        unknown
    >[];
}

const columns = stubColumns([
    { id: 'requester', size: 160 },
    { id: 'purpose', size: 150, fill: true },
    { id: 'amount', size: 150 },
]);

describe('computeColumnLayout', () => {
    it('gives leftover width to the default fill column', () => {
        const layout = computeColumnLayout(columns, 1000);

        expect(layout.widths.get('requester')).toBe(160);
        expect(layout.widths.get('purpose')).toBe(690);
        expect(layout.fills).toEqual(new Set(['purpose']));
        expect(layout.tableWidth).toBe(1000);
    });

    it('gives all leftover width to the expanded column only', () => {
        const layout = computeColumnLayout(columns, 1000, {}, 'requester');

        expect(layout.widths.get('requester')).toBe(700);
        expect(layout.widths.get('purpose')).toBe(150);
        expect(layout.fills).toEqual(new Set(['requester']));
        expect(layout.tableWidth).toBe(1000);
    });

    it('falls back to the fill columns when the expanded column is not visible', () => {
        const layout = computeColumnLayout(columns, 1000, {}, 'hidden');

        expect(layout.widths.get('purpose')).toBe(690);
        expect(layout.fills).toEqual(new Set(['purpose']));
    });
});
