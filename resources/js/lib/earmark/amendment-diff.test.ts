import { describe, expect, it } from 'vite-plus/test';
import type { EarmarkFormData } from '@/types/earmark';
import { diffLines, pendingAmendmentChanges } from './amendment-diff';

const line = (
    code: string | null,
    description: string | null,
    amount: string | null,
) => ({
    code,
    description,
    amount,
});

describe('diffLines', () => {
    it('pairs lines by code and marks added, removed, changed and unchanged', () => {
        const result = diffLines(
            [
                line('A', 'Supplies', '100.00'),
                line('B', 'Fuel', '50.00'),
                line('C', 'Paper', '20.00'),
            ],
            [
                line('A', 'Supplies', '100.00'),
                line('B', 'Fuel', '75.00'),
                line('D', 'Toner', '30.00'),
            ],
        );

        expect(result.map((row) => row.kind)).toEqual([
            'unchanged',
            'changed',
            'added',
            'removed',
        ]);
        expect(result[3].old?.code).toBe('C');
    });

    it('pairs lines without a code by position', () => {
        expect(
            diffLines(
                [line(null, 'Supplies', '10')],
                [line(null, 'Supplies', '12')],
            ).map((row) => row.kind),
        ).toEqual(['changed']);
    });

    it('treats 100 and 100.00 as the same amount', () => {
        expect(
            diffLines([line('A', null, '100')], [line('A', null, '100.00')])[0]
                .kind,
        ).toBe('unchanged');
    });
});

const saved: Pick<
    EarmarkFormData,
    | 'fund_cluster_code'
    | 'fund_details'
    | 'legal_basis'
    | 'earmark_date_to'
    | 'earmark_programs_activities'
    | 'earmark_responsibility_center'
    | 'earmark_object_expenditures'
    | 'remarks'
> = {
    fund_cluster_code: '01',
    fund_details: null,
    legal_basis: 'Section 86 of RA 9184',
    earmark_date_to: '2026-12-31',
    earmark_programs_activities: 'Instruction',
    earmark_responsibility_center: 'CICS',
    earmark_object_expenditures: [line('A', 'Supplies', '500.00')],
    remarks: 'For office supplies',
};

describe('pendingAmendmentChanges', () => {
    it('is empty when nothing changed, ignoring surrounding spaces', () => {
        expect(
            pendingAmendmentChanges(
                saved,
                { ...saved, legal_basis: ' Section 86 of RA 9184 ' },
                '500.00',
            ),
        ).toEqual([]);
    });

    it('lists the fund cluster and the printed fund together, like the server log', () => {
        const changes = pendingAmendmentChanges(
            saved,
            { ...saved, fund_cluster_code: '05' },
            '500.00',
        );

        expect(changes.map((change) => change.field)).toEqual([
            'fund_cluster_code',
            'funding_source',
        ]);
        expect(changes[1]).toMatchObject({
            old: 'Regular Agency Fund (01)',
            new: 'Off-Budgetary Funds (05)',
        });
    });

    it('includes the approved total when the line total changes it', () => {
        const changes = pendingAmendmentChanges(
            saved,
            {
                ...saved,
                earmark_object_expenditures: [line('A', 'Supplies', '550.25')],
            },
            '500.00',
        );

        expect(changes.map((change) => change.field)).toEqual([
            'earmark_object_expenditures',
            'estimated_total',
        ]);
        expect(changes[1]).toMatchObject({ old: '500.00', new: '550.25' });
    });

    it('keeps the stored total when the lines add up to zero', () => {
        const changes = pendingAmendmentChanges(
            saved,
            {
                ...saved,
                earmark_object_expenditures: [line('A', 'Supplies', null)],
            },
            '500.00',
        );

        expect(changes.map((change) => change.field)).toEqual([
            'earmark_object_expenditures',
        ]);
    });
});
