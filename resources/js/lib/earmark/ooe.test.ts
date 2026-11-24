import { describe, expect, it } from 'vite-plus/test';
import {
    hasAmounts,
    isUnlabeled,
    moveRow,
    normalizeRows,
    stripKeys,
    sumCentavos,
    withKeys,
} from './ooe';

const line = (
    code: string | null,
    description: string | null,
    amount: string | null,
) => ({
    code,
    description,
    amount,
});

describe('normalizeRows', () => {
    it('trims values and drops fully empty rows', () => {
        expect(
            normalizeRows([
                line(' (5020301000) ', ' Office Supplies ', '300'),
                line('', '  ', null),
                line(null, 'Other', ''),
            ]),
        ).toEqual([
            line('(5020301000)', 'Office Supplies', '300'),
            line(null, 'Other', null),
        ]);
    });
});

describe('sumCentavos', () => {
    it('sums amounts in centavos, ignoring blank lines', () => {
        expect(
            sumCentavos([
                line('A', null, '0.10'),
                line('B', null, '0.20'),
                line('C', null, null),
            ]),
        ).toBe(30);
    });
});

describe('hasAmounts', () => {
    it('is false when no line has an amount', () => {
        expect(hasAmounts([line('A', 'Supplies', null)])).toBe(false);
    });

    it('counts a zero amount as an amount', () => {
        expect(hasAmounts([line('A', 'Supplies', '0')])).toBe(true);
    });
});

describe('isUnlabeled', () => {
    it('flags a line with an amount but no code or description', () => {
        expect(isUnlabeled(line(null, ' ', '100'))).toBe(true);
        expect(isUnlabeled(line('A', null, '100'))).toBe(false);
    });
});

describe('withKeys and stripKeys', () => {
    it('always gives at least one row and removes client keys before sending', () => {
        const rows = withKeys([]);

        expect(rows).toHaveLength(1);
        expect(stripKeys(rows)).toEqual([line(null, null, null)]);
    });

    it('gives every row a unique key', () => {
        const rows = withKeys([line('A', null, null), line('B', null, null)]);

        expect(new Set(rows.map((row) => row.key)).size).toBe(2);
    });
});

describe('moveRow', () => {
    it('moves a row and ignores moves past either end', () => {
        expect(moveRow(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a']);
        expect(moveRow(['a', 'b'], 0, -1)).toEqual(['a', 'b']);
    });
});
