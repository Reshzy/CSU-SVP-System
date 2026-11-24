import { jsonRequestHeaders } from '@/lib/xsrf';

const SPREADSHEET =
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export type DraftExportResult = 'downloaded' | 'invalid' | 'failed';

function fileName(disposition: string | null): string {
    const match = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(
        disposition ?? '',
    );

    return match ? decodeURIComponent(match[1]) : 'earmark-draft.xlsx';
}

/**
 * POSTs the unsaved form values and saves the watermarked .xlsx the server returns.
 * No earmark number is minted and nothing is written.
 */
export async function downloadDraftExport(
    url: string,
    payload: unknown,
): Promise<DraftExportResult> {
    let response: Response;

    try {
        response = await fetch(url, {
            method: 'POST',
            credentials: 'same-origin',
            headers: {
                ...jsonRequestHeaders(),
                // JSON first so Laravel answers validation failures with a 422, not a redirect.
                Accept: `application/json, ${SPREADSHEET}`,
            },
            body: JSON.stringify(payload),
        });
    } catch {
        return 'failed';
    }

    if (response.status === 422) {
        return 'invalid';
    }

    if (
        !response.ok ||
        !(response.headers.get('Content-Type') ?? '').includes('spreadsheet')
    ) {
        return 'failed';
    }

    const blob = await response.blob();
    const link = document.createElement('a');

    link.href = URL.createObjectURL(blob);
    link.download = fileName(response.headers.get('Content-Disposition'));
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);

    return 'downloaded';
}
