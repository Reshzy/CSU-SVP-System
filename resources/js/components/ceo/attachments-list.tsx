import { ExternalLink, FileText } from 'lucide-react';
import { formatDisplayDate } from '@/lib/earmark/dates';
import type { CeoDocument } from '@/types/ceo';

function formatFileSize(bytes: number | null): string | null {
    if (bytes === null) {
        return null;
    }

    if (bytes < 1024) {
        return `${bytes} B`;
    }

    if (bytes < 1024 * 1024) {
        return `${Math.round(bytes / 1024)} KB`;
    }

    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Files attached to the request; each opens in a new tab. */
export function AttachmentsList({ documents }: { documents: CeoDocument[] }) {
    if (documents.length === 0) {
        return <p className="text-muted-foreground text-sm">No attachments.</p>;
    }

    return (
        <ul className="divide-y rounded-md border">
            {documents.map((document) => (
                <li key={document.id}>
                    <a
                        href={document.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="hover:bg-muted/50 focus-ring flex items-center gap-3 px-3 py-2.5 text-sm"
                    >
                        <FileText
                            className="text-muted-foreground size-4 shrink-0"
                            aria-hidden
                        />
                        <span className="grid min-w-0 flex-1 gap-0.5">
                            <span className="truncate font-medium">
                                {document.title}
                            </span>
                            <span className="text-muted-foreground truncate text-xs">
                                {[
                                    document.file_name,
                                    formatFileSize(document.file_size),
                                    document.created_at &&
                                        formatDisplayDate(document.created_at),
                                ]
                                    .filter(Boolean)
                                    .join(' · ')}
                            </span>
                        </span>
                        <ExternalLink
                            className="text-muted-foreground size-4 shrink-0"
                            aria-hidden
                        />
                        <span className="sr-only">(opens in a new tab)</span>
                    </a>
                </li>
            ))}
        </ul>
    );
}
