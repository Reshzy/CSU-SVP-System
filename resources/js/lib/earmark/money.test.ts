import { describe, expect, it } from 'vite-plus/test';
import cases from '../../../../tests/Fixtures/earmark/money.json';
import {
    formatPeso,
    fromCentavos,
    isValidAmount,
    normalizeAmountInput,
    toCentavos,
} from './money';

describe('toCentavos', () => {
    it.each(cases)('matches the server for $name', ({ input, centavos }) => {
        expect(toCentavos(input)).toBe(centavos);
    });

    it('adds without floating-point drift', () => {
        expect(fromCentavos(toCentavos('0.1') + toCentavos('0.2'))).toBe(
            '0.30',
        );
    });
});

describe('fromCentavos', () => {
    it.each([
        [4820050, '48200.50'],
        [5, '0.05'],
        [0, '0.00'],
        [-1234, '-12.34'],
    ])('formats %i as %s', (centavos, expected) => {
        expect(fromCentavos(centavos)).toBe(expected);
    });
});

describe('isValidAmount', () => {
    it.each(['48200', '48,200.5', '.5', '0'])('accepts %s', (amount) => {
        expect(isValidAmount(amount)).toBe(true);
    });

    it.each(['', '-1', '1.005', 'abc', '1.2.3'])('rejects %s', (amount) => {
        expect(isValidAmount(amount)).toBe(false);
    });
});

describe('normalizeAmountInput', () => {
    it('rounds a valid amount to two decimals', () => {
        expect(normalizeAmountInput('48,200.5')).toBe('48200.50');
    });

    it('keeps invalid text so validation can flag it', () => {
        expect(normalizeAmountInput('12a')).toBe('12a');
    });

    it('turns blank input into an empty string', () => {
        expect(normalizeAmountInput('   ')).toBe('');
    });
});

describe('formatPeso', () => {
    it('formats centavos as pesos with separators', () => {
        expect(formatPeso(4820000)).toBe('₱48,200.00');
    });
});
