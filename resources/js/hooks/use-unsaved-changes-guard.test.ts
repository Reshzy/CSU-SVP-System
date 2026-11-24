import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { useUnsavedChangesGuard } from './use-unsaved-changes-guard';

type BeforeListener = (event: {
    detail: { visit: Record<string, unknown> };
}) => boolean | void;

const inertia = vi.hoisted(() => ({
    listeners: [] as BeforeListener[],
    removed: 0,
    visit: vi.fn(),
}));

vi.mock('@inertiajs/react', () => ({
    router: {
        on: (_event: string, listener: BeforeListener) => {
            inertia.listeners.push(listener);

            return () => {
                inertia.listeners = inertia.listeners.filter(
                    (current) => current !== listener,
                );
                inertia.removed += 1;
            };
        },
        visit: inertia.visit,
    },
}));

function visit(overrides: Record<string, unknown> = {}) {
    return {
        url: new URL('https://app.test/budget/purchase-requests'),
        method: 'get',
        only: [],
        prefetch: false,
        async: false,
        replace: false,
        preserveScroll: false,
        preserveState: false,
        ...overrides,
    };
}

function fireBefore(pending: Record<string, unknown>): boolean | void {
    let result: boolean | void = undefined;

    act(() => {
        for (const listener of inertia.listeners) {
            result = listener({ detail: { visit: pending } });
        }
    });

    return result;
}

describe('useUnsavedChangesGuard', () => {
    beforeEach(() => {
        inertia.listeners = [];
        inertia.removed = 0;
        inertia.visit.mockReset();
    });

    it('does nothing while the form is clean', () => {
        const { result } = renderHook(() => useUnsavedChangesGuard(false));

        expect(inertia.listeners).toHaveLength(0);
        expect(fireBefore(visit())).toBeUndefined();
        expect(result.current.blockedVisit).toBeNull();
    });

    it('holds back a page visit while dirty and opens the dialog', () => {
        const { result } = renderHook(() => useUnsavedChangesGuard(true));

        expect(fireBefore(visit())).toBe(false);
        expect(result.current.blockedVisit).not.toBeNull();
    });

    it('lets form submissions and partial reloads through', () => {
        const { result } = renderHook(() => useUnsavedChangesGuard(true));

        expect(fireBefore(visit({ method: 'put' }))).toBeUndefined();
        expect(fireBefore(visit({ only: ['amendments'] }))).toBeUndefined();
        expect(result.current.blockedVisit).toBeNull();
    });

    it('continues the held-back visit when the officer chooses to leave', () => {
        const { result } = renderHook(() => useUnsavedChangesGuard(true));

        fireBefore(visit());
        act(() => result.current.leave());

        expect(inertia.visit).toHaveBeenCalledOnce();
        expect(result.current.blockedVisit).toBeNull();
        expect(fireBefore(visit())).toBeUndefined();
    });

    it('stays on the page when the officer chooses to stay', () => {
        const { result } = renderHook(() => useUnsavedChangesGuard(true));

        fireBefore(visit());
        act(() => result.current.stay());

        expect(inertia.visit).not.toHaveBeenCalled();
        expect(result.current.blockedVisit).toBeNull();
    });

    it('warns before closing the tab only while dirty', () => {
        const { rerender } = renderHook(
            ({ dirty }) => useUnsavedChangesGuard(dirty),
            {
                initialProps: { dirty: true },
            },
        );

        const whileDirty = new Event('beforeunload', { cancelable: true });
        window.dispatchEvent(whileDirty);

        expect(whileDirty.defaultPrevented).toBe(true);

        rerender({ dirty: false });

        const afterSave = new Event('beforeunload', { cancelable: true });
        window.dispatchEvent(afterSave);

        expect(afterSave.defaultPrevented).toBe(false);
        expect(inertia.listeners).toHaveLength(0);
    });
});
