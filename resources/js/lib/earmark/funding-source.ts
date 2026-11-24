import type { FundClusterCode } from '@/types/earmark';

/** Mirror of `App\Support\Earmark\FundingSource` labels (display only; the server recomputes). */
const LABELS: Record<FundClusterCode, string> = {
    '01': 'Regular Agency Fund',
    '05': 'Off-Budgetary Funds',
    '06': 'Internally Generated Income (IGE)',
    '07': 'Trust Receipts',
};

/**
 * The fund line printed on the earmark: "{Label} ({code})" or "{Label} - {details} ({code})".
 * A trailing "(NN)" typed into the details is dropped. Null for an empty or unknown cluster.
 */
export function formatFundingSource(
    code: string | null | undefined,
    details: string | null | undefined,
): string | null {
    const label = LABELS[(code ?? '') as FundClusterCode];

    if (label === undefined) {
        return null;
    }

    const cleaned = (details ?? '')
        .trim()
        .replace(/\s*\(\d{2}\)\s*$/, '')
        .trim();

    return cleaned === ''
        ? `${label} (${code})`
        : `${label} - ${cleaned} (${code})`;
}
