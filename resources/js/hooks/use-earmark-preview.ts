import { useEffect, useState } from 'react';
import { jsonRequestHeaders } from '@/lib/xsrf';
import type { EarmarkPreview } from '@/types/earmark';

const DEBOUNCE_MS = 600;

export type EarmarkPreviewState = {
    /** `invalid`: the current values fail validation, so the last good preview is kept. */
    status: 'loading' | 'ready' | 'invalid' | 'error';
    preview: EarmarkPreview | null;
};

/**
 * Cell values of the earmark document for the current (unsaved) form values.
 * Debounced, and each new input aborts the request in flight. The endpoint never writes.
 */
export function useEarmarkPreview(
    url: string,
    payload: unknown,
): EarmarkPreviewState {
    const [state, setState] = useState<EarmarkPreviewState>({
        status: 'loading',
        preview: null,
    });
    const body = JSON.stringify(payload);

    useEffect(() => {
        const controller = new AbortController();

        const timer = window.setTimeout(() => {
            setState((current) => ({ ...current, status: 'loading' }));

            fetch(url, {
                method: 'POST',
                credentials: 'same-origin',
                headers: jsonRequestHeaders(),
                body,
                signal: controller.signal,
            })
                .then(async (response) => {
                    if (response.status === 422) {
                        setState((current) => ({
                            ...current,
                            status: 'invalid',
                        }));

                        return;
                    }

                    if (!response.ok) {
                        throw new Error(`Preview failed (${response.status})`);
                    }

                    const preview = (await response.json()) as EarmarkPreview;

                    setState({ status: 'ready', preview });
                })
                .catch((error: unknown) => {
                    if (
                        error instanceof DOMException &&
                        error.name === 'AbortError'
                    ) {
                        return;
                    }

                    setState((current) => ({ ...current, status: 'error' }));
                });
        }, DEBOUNCE_MS);

        return () => {
            window.clearTimeout(timer);
            controller.abort();
        };
    }, [url, body]);

    return state;
}
