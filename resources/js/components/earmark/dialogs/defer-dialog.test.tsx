import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vite-plus/test';
import { DeferDialog } from './defer-dialog';

function renderDialog() {
    render(
        <DeferDialog
            open
            onOpenChange={() => {}}
            purchaseRequestId={6}
            releasedAmount="48200.00"
        />,
    );

    return screen.getByRole('button', {
        name: 'Defer request',
    }) as HTMLButtonElement;
}

describe('DeferDialog', () => {
    it('states the budget that will be released', () => {
        renderDialog();

        expect(screen.getByText(/₱48,200\.00/)).toBeTruthy();
    });

    it('keeps Defer disabled until the trimmed reason has 10 characters', async () => {
        const user = userEvent.setup();
        const button = renderDialog();
        const reason = screen.getByLabelText(/Reason for deferral/);

        await user.type(reason, '   too short   ');

        expect(button.disabled).toBe(true);
        expect(screen.getByText(/9 \/ 10/)).toBeTruthy();

        await user.type(reason, 'x');

        expect(button.disabled).toBe(false);
    });
});
