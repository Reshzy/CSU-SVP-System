import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vite-plus/test';
import { withKeys } from '@/lib/earmark/ooe';
import type { OoeRow } from '@/lib/earmark/ooe';
import type { ObjectOfExpenditureRow } from '@/types/earmark';
import { OoeGrid } from './ooe-grid';

function Harness({
    initial,
    errors = {},
    estimatedTotal = '0.00',
}: {
    initial: ObjectOfExpenditureRow[];
    errors?: Record<string, string>;
    estimatedTotal?: string;
}) {
    const [rows, setRows] = useState<OoeRow[]>(() => withKeys(initial));

    return (
        <OoeGrid
            rows={rows}
            onRowsChange={setRows}
            errors={errors}
            codeSuggestions={[]}
            estimatedTotal={estimatedTotal}
        />
    );
}

const line = (
    code: string | null,
    description: string | null,
    amount: string | null,
) => ({
    code,
    description,
    amount,
});

function totalText(): string {
    const label = screen.getByText('Total');

    return label.parentElement?.textContent ?? '';
}

describe('OoeGrid', () => {
    it('adds a line and focuses its code when Enter is pressed in the last amount', async () => {
        const user = userEvent.setup();
        render(<Harness initial={[line('A', 'Supplies', '100.00')]} />);

        await user.click(screen.getByLabelText('Line 1 amount'));
        await user.keyboard('{Enter}');

        expect(screen.getByLabelText('Line 2 code')).toBe(
            document.activeElement,
        );
    });

    it('removes an empty line with Ctrl+Backspace', async () => {
        const user = userEvent.setup();
        render(
            <Harness
                initial={[
                    line('A', 'Supplies', '100.00'),
                    line(null, null, null),
                ]}
            />,
        );

        await user.click(screen.getByLabelText('Line 2 description'));
        await user.keyboard('{Control>}{Backspace}{/Control}');

        expect(screen.queryByLabelText('Line 2 description')).toBeNull();
    });

    it('keeps a line that has values when Ctrl+Backspace is pressed', async () => {
        const user = userEvent.setup();
        render(
            <Harness
                initial={[
                    line('A', 'Supplies', '100.00'),
                    line(null, 'Fuel', null),
                ]}
            />,
        );

        await user.click(screen.getByLabelText('Line 2 description'));
        await user.keyboard('{Control>}{Backspace}{/Control}');

        expect(screen.getByLabelText('Line 2 description')).toBeTruthy();
    });

    it('moves a line down with Alt+ArrowDown', async () => {
        const user = userEvent.setup();
        render(
            <Harness
                initial={[
                    line('A', 'Supplies', '1.00'),
                    line('B', 'Fuel', '2.00'),
                ]}
            />,
        );

        await user.click(screen.getByLabelText('Line 1 description'));
        await user.keyboard('{Alt>}{ArrowDown}{/Alt}');

        expect(
            (screen.getByLabelText('Line 1 description') as HTMLInputElement)
                .value,
        ).toBe('Fuel');
        expect(
            (screen.getByLabelText('Line 2 description') as HTMLInputElement)
                .value,
        ).toBe('Supplies');
    });

    it('updates the running total as amounts are typed', async () => {
        const user = userEvent.setup();
        render(
            <Harness
                initial={[
                    line('A', 'Supplies', '100.00'),
                    line('B', 'Fuel', null),
                ]}
            />,
        );

        expect(totalText()).toContain('100.00');

        await user.type(screen.getByLabelText('Line 2 amount'), '50.25');

        expect(totalText()).toContain('150.25');
    });

    it('shows a server error on the line it belongs to', () => {
        render(
            <Harness
                initial={[
                    line('A', 'Supplies', '1.00'),
                    line('B', 'Fuel', '1.005'),
                ]}
                errors={{
                    'earmark_object_expenditures.1.amount':
                        'Line 2: amount can have at most 2 decimal places.',
                }}
            />,
        );

        const secondLine = screen.getByRole('group', { name: 'Line 2' });

        expect(
            within(secondLine).getByText(
                'Line 2 amount: amount can have at most 2 decimal places.',
            ),
        ).toBeTruthy();
        expect(
            within(screen.getByRole('group', { name: 'Line 1' })).queryByText(
                /decimal places/,
            ),
        ).toBeNull();
    });

    it('warns when a line has an amount but no label', () => {
        render(<Harness initial={[line(null, null, '100.00')]} />);

        expect(screen.getByText(/Add a code or description/)).toBeTruthy();
    });

    it('offers to start with one line for the PR total and fills it', async () => {
        const user = userEvent.setup();
        render(<Harness initial={[]} estimatedTotal="48200.00" />);

        await user.click(
            screen.getByRole('button', {
                name: 'Start with one line for the PR total',
            }),
        );

        expect(totalText()).toContain('48,200.00');
    });
});
