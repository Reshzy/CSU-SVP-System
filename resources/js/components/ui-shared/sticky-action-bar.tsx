import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** Page-wide action bar pinned to the bottom of the viewport while the page scrolls. */
export function StickyActionBar({
    children,
    className,
    label = 'Page actions',
}: {
    children: ReactNode;
    className?: string;
    label?: string;
}) {
    return (
        <div
            role="region"
            aria-label={label}
            className={cn(
                'bg-background/85 supports-[backdrop-filter]:bg-background/70 sticky bottom-0 z-20 mt-auto border-t backdrop-blur',
                className,
            )}
        >
            <div className="mx-auto flex min-h-16 w-full max-w-[1400px] items-center gap-2 px-4 py-2">
                {children}
            </div>
        </div>
    );
}
