import type { FormDataKeys, FormDataType } from '@inertiajs/core';
import { useForm } from '@inertiajs/react';
import { jsonRequestHeaders } from '@/lib/xsrf';

type HttpMethod = 'post' | 'put' | 'patch';

type PrecognitiveOptions<TForm> = {
    /** Shapes the body sent for live validation (e.g. dropping client-only keys). */
    payload?: (data: TForm) => unknown;
};

export function usePrecognitiveForm<TForm extends FormDataType<TForm>>(
    method: HttpMethod,
    url: string,
    initial: TForm,
    options: PrecognitiveOptions<TForm> = {},
) {
    const form = useForm<TForm>(initial);

    function validate(field: FormDataKeys<TForm>): void {
        fetch(url, {
            method: method.toUpperCase(),
            credentials: 'same-origin',
            headers: {
                ...jsonRequestHeaders(),
                Precognition: 'true',
                'Precognition-Validate-Only': field,
            },
            body: JSON.stringify(
                options.payload ? options.payload(form.data) : form.data,
            ),
        })
            .then(async (response) => {
                if (response.status === 422) {
                    const body = (await response.json()) as {
                        errors?: Record<string, string[]>;
                    };
                    const messages = body.errors?.[field];

                    if (messages?.[0]) {
                        form.setError(field, messages[0]);
                    }

                    return;
                }

                form.clearErrors(field);
            })
            .catch(() => {
                // Live validation is best-effort; submit still hits the full request.
            });
    }

    return { ...form, validate };
}
