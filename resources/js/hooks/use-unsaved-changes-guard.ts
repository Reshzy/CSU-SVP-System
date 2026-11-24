import type { PendingVisit } from '@inertiajs/core';
import { router } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';

export type UnsavedChangesGuard = {
    /** The navigation that was held back, while the leave dialog is open. */
    blockedVisit: PendingVisit | null;
    /** Close the dialog and stay on the page. */
    stay: () => void;
    /** Continue the held-back navigation, discarding changes. */
    leave: () => void;
};

/**
 * Holds back in-app page visits and warns on tab close/reload while `isDirty`.
 * Form submissions (non-GET) and partial reloads are never blocked.
 */
export function useUnsavedChangesGuard(isDirty: boolean): UnsavedChangesGuard {
    const [blockedVisit, setBlockedVisit] = useState<PendingVisit | null>(null);
    const bypass = useRef(false);

    useEffect(() => {
        if (!isDirty) {
            return;
        }

        function onBeforeUnload(event: BeforeUnloadEvent): void {
            if (bypass.current) {
                return;
            }

            event.preventDefault();
            event.returnValue = '';
        }

        window.addEventListener('beforeunload', onBeforeUnload);

        const removeBefore = router.on('before', (event) => {
            const visit = event.detail.visit;

            if (
                bypass.current ||
                visit.method !== 'get' ||
                visit.only.length > 0 ||
                visit.prefetch ||
                visit.async
            ) {
                return;
            }

            setBlockedVisit(visit);

            return false;
        });

        return () => {
            window.removeEventListener('beforeunload', onBeforeUnload);
            removeBefore();
        };
    }, [isDirty]);

    function stay(): void {
        setBlockedVisit(null);
    }

    function leave(): void {
        const visit = blockedVisit;

        setBlockedVisit(null);

        if (visit === null) {
            return;
        }

        bypass.current = true;
        router.visit(visit.url, {
            method: visit.method,
            replace: visit.replace,
            preserveScroll: visit.preserveScroll,
            preserveState: visit.preserveState,
        });
    }

    return { blockedVisit, stay, leave };
}
