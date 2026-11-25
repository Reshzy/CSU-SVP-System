/** Trimmed, with runs of whitespace collapsed; mirror of `ProcurementTypes::normalize()`. */
export function normalizeProcurementType(
    value: string | null | undefined,
): string {
    return (value ?? '').replace(/\s+/gu, ' ').trim();
}

/**
 * The PR line printed under Remarks; mirror of `ProcurementTypes::purchaseRequestLine()`:
 * "[{PROCUREMENT TYPE} ]PR. NO. {number}[ DATED: {m.d.Y}]", with PR-MMYY-#### shown as MMYY.####.
 * The date is read from the ISO string as sent, so it matches the server's timezone.
 */
export function formatPurchaseRequestLine(
    procurementType: string | null | undefined,
    prNumber: string | null | undefined,
    createdAt: string | null | undefined,
): string {
    const number = (prNumber ?? '').replace(/^PR-(\d{4})-(\d{4})$/, '$1.$2');
    let line = `PR. NO. ${number}`;
    const date = /^(\d{4})-(\d{2})-(\d{2})/.exec(createdAt ?? '');

    if (date) {
        line += ` DATED: ${date[2]}.${date[3]}.${date[1]}`;
    }

    const printed = normalizeProcurementType(procurementType).toUpperCase();

    return printed === '' ? line : `${printed} ${line}`;
}
