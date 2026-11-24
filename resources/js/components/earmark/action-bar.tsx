import {
    ArrowRight,
    ChevronDown,
    Download,
    Eye,
    Keyboard,
    LoaderCircle,
    MoreHorizontal,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@/components/ui/popover';
import {
    Tooltip,
    TooltipContent,
    TooltipTrigger,
} from '@/components/ui/tooltip';
import { StickyActionBar } from '@/components/ui-shared/sticky-action-bar';
import { cn } from '@/lib/utils';

export type DraftStatus = 'idle' | 'saving' | 'saved' | 'error';

const SHORTCUTS: [string, string][] = [
    ['Ctrl/⌘ + S', 'Save draft'],
    ['Ctrl/⌘ + Enter', 'Approve & send to CEO'],
    ['Enter (last amount)', 'Add an expenditure line'],
    ['Ctrl + Backspace', 'Remove an empty line'],
    ['Alt + ↑ / ↓', 'Move a line'],
];

function ShortcutHelp() {
    return (
        <Popover>
            <PopoverTrigger asChild>
                <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Keyboard shortcuts"
                    className="hidden md:inline-flex"
                >
                    <Keyboard />
                </Button>
            </PopoverTrigger>
            <PopoverContent align="start" side="top" className="w-80">
                <p className="mb-2 text-sm font-medium">Keyboard shortcuts</p>
                <dl className="grid gap-1.5 text-sm">
                    {SHORTCUTS.map(([keys, action]) => (
                        <div key={keys} className="flex justify-between gap-3">
                            <dt>
                                <kbd className="bg-muted rounded border px-1.5 py-0.5 font-mono text-xs">
                                    {keys}
                                </kbd>
                            </dt>
                            <dd className="text-muted-foreground text-right">
                                {action}
                            </dd>
                        </div>
                    ))}
                </dl>
            </PopoverContent>
        </Popover>
    );
}

export function StatusText({
    children,
    tone = 'muted',
}: {
    children: ReactNode;
    tone?: 'muted' | 'dirty' | 'error';
}) {
    return (
        <p
            aria-live="polite"
            className={cn(
                'min-w-0 truncate text-sm',
                tone === 'muted' && 'text-muted-foreground',
                tone === 'dirty' && 'text-foreground',
                tone === 'error' && 'text-destructive',
            )}
        >
            {children}
        </p>
    );
}

type ReviewActionBarProps = {
    status: ReactNode;
    canDefer: boolean;
    canSaveDraft: boolean;
    canApprove: boolean;
    draftSaving: boolean;
    processing: boolean;
    /** Reasons Approve cannot proceed yet; listed in its tooltip. */
    approveBlockers: string[];
    onDefer: () => void;
    onSaveDraft: () => void;
    onOpenPreview: () => void;
    onDownloadDraft: () => void;
    onApprove: () => void;
};

/** Review mode: status, Defer…, Save draft, Preview ▾, Approve & send to CEO. */
export function ReviewActionBar({
    status,
    canDefer,
    canSaveDraft,
    canApprove,
    draftSaving,
    processing,
    approveBlockers,
    onDefer,
    onSaveDraft,
    onOpenPreview,
    onDownloadDraft,
    onApprove,
}: ReviewActionBarProps) {
    const blocked = approveBlockers.length > 0;

    return (
        <StickyActionBar label="Earmark actions">
            <ShortcutHelp />
            <div className="min-w-0 flex-1">{status}</div>

            <div className="hidden items-center gap-2 md:flex">
                {canDefer && (
                    <Button
                        type="button"
                        variant="outline"
                        className="border-destructive/50 text-destructive hover:border-destructive hover:bg-destructive hover:text-white"
                        disabled={processing}
                        onClick={onDefer}
                    >
                        Defer…
                    </Button>
                )}
                {canSaveDraft && (
                    <Button
                        type="button"
                        variant="outline"
                        disabled={processing}
                        onClick={onSaveDraft}
                    >
                        {draftSaving && (
                            <LoaderCircle
                                className="animate-spin motion-reduce:animate-none"
                                aria-hidden
                            />
                        )}
                        Save draft
                    </Button>
                )}
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button
                            type="button"
                            variant="outline"
                            disabled={processing}
                        >
                            Preview <ChevronDown aria-hidden />
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" side="top">
                        <DropdownMenuItem onSelect={onOpenPreview}>
                            <Eye /> Open preview
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={onDownloadDraft}>
                            <Download /> Download draft .xlsx
                        </DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>
            </div>

            <div className="md:hidden">
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            aria-label="More actions"
                            disabled={processing}
                        >
                            <MoreHorizontal />
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" side="top">
                        {canSaveDraft && (
                            <DropdownMenuItem onSelect={onSaveDraft}>
                                Save draft
                            </DropdownMenuItem>
                        )}
                        <DropdownMenuItem onSelect={onOpenPreview}>
                            <Eye /> Open preview
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={onDownloadDraft}>
                            <Download /> Download draft .xlsx
                        </DropdownMenuItem>
                        {canDefer && (
                            <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                    variant="destructive"
                                    onSelect={onDefer}
                                >
                                    Defer…
                                </DropdownMenuItem>
                            </>
                        )}
                    </DropdownMenuContent>
                </DropdownMenu>
            </div>

            {canApprove && (
                <Tooltip>
                    <TooltipTrigger asChild>
                        <Button
                            type="button"
                            aria-disabled={blocked || processing}
                            aria-describedby={
                                blocked ? 'approve-blockers' : undefined
                            }
                            className={cn(blocked && 'opacity-60')}
                            disabled={processing}
                            onClick={onApprove}
                        >
                            <span className="hidden sm:inline">
                                Approve &amp; send to CEO
                            </span>
                            <span className="sm:hidden">Approve</span>
                            <ArrowRight aria-hidden />
                        </Button>
                    </TooltipTrigger>
                    {blocked && (
                        <TooltipContent
                            side="top"
                            align="end"
                            className="max-w-xs"
                        >
                            <div id="approve-blockers">
                                <p className="mb-1 font-medium">
                                    Before approving:
                                </p>
                                <ul className="list-disc space-y-0.5 pl-4">
                                    {approveBlockers
                                        .slice(0, 6)
                                        .map((blocker) => (
                                            <li key={blocker}>{blocker}</li>
                                        ))}
                                    {approveBlockers.length > 6 && (
                                        <li>
                                            and {approveBlockers.length - 6}{' '}
                                            more
                                        </li>
                                    )}
                                </ul>
                            </div>
                        </TooltipContent>
                    )}
                </Tooltip>
            )}
        </StickyActionBar>
    );
}

/** Amend mode: status, Export, Save amendment. */
export function AmendActionBar({
    status,
    canAmend,
    canExport,
    exportUrl,
    isDirty,
    processing,
    onSave,
}: {
    status: ReactNode;
    canAmend: boolean;
    canExport: boolean;
    exportUrl: string;
    isDirty: boolean;
    processing: boolean;
    onSave: () => void;
}) {
    return (
        <StickyActionBar label="Earmark actions">
            <div className="min-w-0 flex-1">{status}</div>
            {canExport && (
                <Button type="button" variant="outline" asChild>
                    <a href={exportUrl}>
                        <Download aria-hidden /> Export
                    </a>
                </Button>
            )}
            {canAmend && (
                <Button
                    type="button"
                    disabled={!isDirty || processing}
                    onClick={onSave}
                >
                    {processing && (
                        <LoaderCircle
                            className="animate-spin motion-reduce:animate-none"
                            aria-hidden
                        />
                    )}
                    {processing ? 'Saving…' : 'Save amendment'}
                </Button>
            )}
        </StickyActionBar>
    );
}
