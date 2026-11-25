import { act, renderHook, waitFor } from '@testing-library/react';
import {
    afterEach,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from 'vite-plus/test';
import { usePrecognitiveForm } from './use-precognitive-form';

type Deferred = {
    body: Record<string, unknown>;
    resolve: (response: Response) => void;
};

let requests: Deferred[] = [];

function respond422(field: string, message: string): Response {
    return new Response(JSON.stringify({ errors: { [field]: [message] } }), {
        status: 422,
        headers: { 'Content-Type': 'application/json' },
    });
}

function renderForm() {
    return renderHook(() =>
        usePrecognitiveForm('put', '/earmark', {
            procurement_type: '',
            remarks: '',
        }),
    );
}

beforeEach(() => {
    requests = [];
    vi.stubGlobal(
        'fetch',
        vi.fn(
            (_url: string, init: RequestInit & { body: string }) =>
                new Promise<Response>((resolve) => {
                    requests.push({
                        body: JSON.parse(init.body),
                        resolve,
                    });
                }),
        ),
    );
});

afterEach(() => {
    vi.unstubAllGlobals();
});

describe('usePrecognitiveForm validate', () => {
    it('validates the value set in the same handler, not the previous one', async () => {
        const { result } = renderForm();

        act(() => {
            result.current.setData('procurement_type', 'Equipment');
            result.current.validate('procurement_type');
        });

        await waitFor(() => expect(requests).toHaveLength(1));
        expect(requests[0].body.procurement_type).toBe('Equipment');
    });

    it('ignores a late error for a value the field no longer has', async () => {
        const { result } = renderForm();

        act(() => result.current.validate('procurement_type'));
        await waitFor(() => expect(requests).toHaveLength(1));

        act(() => result.current.setData('procurement_type', 'Equipment'));

        await act(async () => {
            requests[0].resolve(
                respond422(
                    'procurement_type',
                    'Pick or type a procurement type.',
                ),
            );
        });

        expect(result.current.errors.procurement_type).toBeUndefined();
    });

    it('still shows a server error for the current value', async () => {
        const { result } = renderForm();

        act(() => result.current.validate('remarks'));
        await waitFor(() => expect(requests).toHaveLength(1));

        await act(async () => {
            requests[0].resolve(
                respond422(
                    'remarks',
                    'Remarks are required to forward to CEO for approval.',
                ),
            );
        });

        await waitFor(() =>
            expect(result.current.errors.remarks).toBe(
                'Remarks are required to forward to CEO for approval.',
            ),
        );
    });
});
