import { createContext, useContext } from 'react';
import type { WorkspaceFormData } from '@/lib/earmark/schema';
import type { EarmarkWorkspaceProps } from '@/types/earmark';

export type EarmarkWorkspaceContextValue = {
    mode: EarmarkWorkspaceProps['mode'];
    /** True for amend mode on a deferred/cancelled request, or while submitting. */
    readOnly: boolean;
    data: WorkspaceFormData;
    setField: <K extends keyof WorkspaceFormData>(
        field: K,
        value: WorkspaceFormData[K],
    ) => void;
    /** Errors to show now (server errors and client errors of touched fields). */
    errors: Record<string, string | undefined>;
    /** Mark a field as visited; runs live server validation for top-level fields. */
    touch: (errorKey: string) => void;
    purchaseRequest: EarmarkWorkspaceProps['purchaseRequest'];
    options: EarmarkWorkspaceProps['options'];
    suggestions: EarmarkWorkspaceProps['suggestions'];
};

export const EarmarkWorkspaceContext =
    createContext<EarmarkWorkspaceContextValue | null>(null);

export function useEarmarkWorkspace(): EarmarkWorkspaceContextValue {
    const context = useContext(EarmarkWorkspaceContext);

    if (context === null) {
        throw new Error(
            'useEarmarkWorkspace must be used inside the earmark workspace.',
        );
    }

    return context;
}
