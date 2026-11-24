import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vite-plus/test';
import { ReconciliationCard, reconciliationState } from './reconciliation-card';
import type { Reconciliation } from './reconciliation-card';

const base: Reconciliation = {
    lineTotal: 4820000,
    approvedTotal: 4820000,
    estimatedTotal: 4820000,
    hasLineAmounts: true,
};

describe('reconciliationState', () => {
    it.each([
        ['match', base],
        ['differs', { ...base, approvedTotal: 4920000 }],
        ['no-lines', { ...base, lineTotal: 0, hasLineAmounts: false }],
    ] as const)('is %s', (expected, reconciliation) => {
        expect(reconciliationState(reconciliation)).toBe(expected);
    });
});

describe('ReconciliationCard', () => {
    it('says the totals match', () => {
        render(<ReconciliationCard reconciliation={base} />);

        expect(screen.getByText('Totals match')).toBeTruthy();
    });

    it('states the difference in pesos when the totals differ', () => {
        render(
            <ReconciliationCard
                reconciliation={{ ...base, approvedTotal: 4920000 }}
            />,
        );

        expect(screen.getByText('Differs by ₱1,000.00')).toBeTruthy();
    });

    it('explains where the total prints when no line has an amount', () => {
        render(
            <ReconciliationCard
                reconciliation={{
                    ...base,
                    lineTotal: 0,
                    hasLineAmounts: false,
                }}
            />,
        );

        expect(
            screen.getByText(/approved total prints on the first line/),
        ).toBeTruthy();
    });

    it('announces changes to screen readers', () => {
        const { container } = render(
            <ReconciliationCard reconciliation={base} />,
        );

        expect(container.querySelector('[aria-live="polite"]')).not.toBeNull();
    });
});
