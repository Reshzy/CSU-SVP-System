const displayDate = new Intl.DateTimeFormat('en-PH', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
});

const displayDateTime = new Intl.DateTimeFormat('en-PH', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
});

const displayTime = new Intl.DateTimeFormat('en-PH', {
    hour: 'numeric',
    minute: '2-digit',
});

function parse(value: string): Date {
    // A bare Y-m-d is a calendar date, not UTC midnight.
    return new Date(
        /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00` : value,
    );
}

/** "19 Nov 2026" — the UI date format (the document keeps "November 19, 2026"). */
export function formatDisplayDate(value: string | null | undefined): string {
    return value ? displayDate.format(parse(value)) : '—';
}

/** "19 Nov, 10:42 AM" */
export function formatDisplayDateTime(
    value: string | null | undefined,
): string {
    return value ? displayDateTime.format(parse(value)) : '—';
}

/** "10:42 AM" for today, otherwise "19 Nov, 10:42 AM". */
export function formatSavedAt(value: string): string {
    const date = parse(value);

    return date.toDateString() === new Date().toDateString()
        ? displayTime.format(date)
        : displayDateTime.format(date);
}

/** Local Y-m-d for a date input. */
export function toDateInput(date: Date): string {
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');

    return `${date.getFullYear()}-${month}-${day}`;
}

/** Whole days between an ISO timestamp and now. */
export function daysSince(value: string | null | undefined): number {
    if (!value) {
        return 0;
    }

    return Math.max(
        0,
        Math.floor((Date.now() - parse(value).getTime()) / 86_400_000),
    );
}
