import type { FormDataKeys, FormDataType } from '@inertiajs/core';
import { useForm } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';
import { jsonRequestHeaders } from '@/lib/xsrf';

type HttpMethod = 'post' | 'put' | 'patch';

type PrecognitiveOptions<TForm> = {
    /** Shapes the body sent for live validation (e.g. dropping client-only keys). */
    payload?: (data: TForm) => unknown;
};

/** The value at a dotted form key, e.g. `items.0.name`, serialized for comparison. */
function serializedValueAt(data: unknown, field: string): string {
    const value = field
        .split('.')
        .reduce<unknown>(
            (current, segment) =>
                current !== null && typeof current === 'object'
                    ? (current as Record<string, unknown>)[segment]
                    : undefined,
            data,
        );

    return JSON.stringify(value ?? null);
}

/**
 * Inertia `useForm` plus best-effort live server validation (Laravel Precognition).
 *
 * `validate(field)` runs after the next render, so a `setData` + `validate` in the same
 * handler (quick-fill buttons) validates the new value. A response is dropped when the
 * field changed while it was in flight, so a slow "required" never lands on a filled field.
 */
export function usePrecognitiveForm<TForm extends FormDataType<TForm>>(
    method: HttpMethod,
    url: string,
    initial: TForm,
    options: PrecognitiveOptions<TForm> = {},
) {
    const form = useForm<TForm>(initial);
    const { setError, clearErrors } = form;

    const latestData = useRef(form.data);
    const latestPayload = useRef(options.payload);
    const queuedFields = useRef(new Set<FormDataKeys<TForm>>());
    const inFlight = useRef(new Map<string, AbortController>());
    const [validationTick, setValidationTick] = useState(0);

    useEffect(() => {
        latestData.current = form.data;
        latestPayload.current = options.payload;
    });

    useEffect(() => {
        if (queuedFields.current.size === 0) {
            return;
        }

        const fields = Array.from(queuedFields.current);
        const data = latestData.current;
        const body = JSON.stringify(
            latestPayload.current ? latestPayload.current(data) : data,
        );

        queuedFields.current.clear();

        for (const field of fields) {
            const key = String(field);
            const sentValue = serializedValueAt(data, key);
            const controller = new AbortController();

            inFlight.current.get(key)?.abort();
            inFlight.current.set(key, controller);

            const isStale = (): boolean =>
                controller.signal.aborted ||
                serializedValueAt(latestData.current, key) !== sentValue;

            fetch(url, {
                method: method.toUpperCase(),
                credentials: 'same-origin',
                headers: {
                    ...jsonRequestHeaders(),
                    Precognition: 'true',
                    'Precognition-Validate-Only': key,
                },
                body,
                signal: controller.signal,
            })
                .then(async (response) => {
                    if (isStale()) {
                        return;
                    }

                    if (response.status === 422) {
                        const responseBody = (await response.json()) as {
                            errors?: Record<string, string[]>;
                        };
                        const messages = responseBody.errors?.[key];

                        if (messages?.[0] && !isStale()) {
                            setError(field, messages[0]);
                        }

                        return;
                    }

                    clearErrors(field);
                })
                .catch(() => {
                    // Live validation is best-effort; submit still hits the full request.
                })
                .finally(() => {
                    if (inFlight.current.get(key) === controller) {
                        inFlight.current.delete(key);
                    }
                });
        }
    }, [validationTick, method, url, setError, clearErrors]);

    useEffect(() => {
        const requests = inFlight.current;

        return () => {
            for (const controller of requests.values()) {
                controller.abort();
            }
        };
    }, []);

    function validate(field: FormDataKeys<TForm>): void {
        queuedFields.current.add(field);
        setValidationTick((tick) => tick + 1);
    }

    return { ...form, validate };
}
