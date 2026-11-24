import { Deferred } from '@inertiajs/react';
import { Eye, PanelRight } from 'lucide-react';
import {
    DepartmentBudgetCard,
    DepartmentBudgetSkeleton,
} from '@/components/earmark/rail/department-budget-card';
import { DocumentPreviewCard } from '@/components/earmark/rail/document-preview-card';
import {
    ReconciliationCard,
    ReconciliationStatus,
} from '@/components/earmark/rail/reconciliation-card';
import type { Reconciliation } from '@/components/earmark/rail/reconciliation-card';
import { HistoryPanel } from '@/components/earmark/rail/history-panel';
import { RequestCard } from '@/components/earmark/rail/request-card';
import { Button } from '@/components/ui/button';
import {
    Sheet,
    SheetContent,
    SheetDescription,
    SheetHeader,
    SheetTitle,
    SheetTrigger,
} from '@/components/ui/sheet';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Money } from '@/components/ui-shared/money';
import type { EarmarkPreviewState } from '@/hooks/use-earmark-preview';
import { cn } from '@/lib/utils';
import type { EarmarkWorkspaceProps } from '@/types/earmark';

type WorkspaceRailProps = {
    mode: EarmarkWorkspaceProps['mode'];
    reconciliation: Reconciliation;
    purchaseRequest: EarmarkWorkspaceProps['purchaseRequest'];
    departmentBudget: EarmarkWorkspaceProps['departmentBudget'];
    activities: EarmarkWorkspaceProps['activities'];
    preview: EarmarkPreviewState;
    onOpenPreview: () => void;
    /** Amend mode: amendment history, shown in a History tab beside the summary cards. */
    amendments?: EarmarkWorkspaceProps['amendments'];
    clusterLabel: (code: string) => string;
    /**
     * `column`: the sticky desktop rail (preview card only from 1280 px, a button below).
     * `sheet`: everything, inside the summary sheet below 1024 px.
     */
    variant: 'column' | 'sheet';
};

/** Context cards beside the form: the numbers that must agree, budget, request and preview. */
export function WorkspaceRail({
    mode,
    reconciliation,
    purchaseRequest,
    departmentBudget,
    activities,
    preview,
    onOpenPreview,
    amendments,
    clusterLabel,
    variant,
}: WorkspaceRailProps) {
    const hasNumber = purchaseRequest.earmark_id !== null;

    const summary = (
        <div className="grid gap-4">
            <ReconciliationCard
                reconciliation={reconciliation}
                showApproved={mode === 'review'}
            />
            <Deferred
                data="departmentBudget"
                fallback={<DepartmentBudgetSkeleton />}
            >
                {departmentBudget ? (
                    <DepartmentBudgetCard
                        budget={departmentBudget}
                        approvedTotal={reconciliation.approvedTotal}
                        estimatedTotal={reconciliation.estimatedTotal}
                    />
                ) : (
                    <DepartmentBudgetSkeleton />
                )}
            </Deferred>
            <RequestCard
                purchaseRequest={purchaseRequest}
                activities={activities}
            />
            <div className={cn(variant === 'column' && 'hidden @6xl:block')}>
                <DocumentPreviewCard
                    state={preview}
                    hasNumber={hasNumber}
                    onExpand={onOpenPreview}
                />
            </div>
            {variant === 'column' && (
                <Button
                    type="button"
                    variant="outline"
                    className="@6xl:hidden"
                    onClick={onOpenPreview}
                >
                    <Eye aria-hidden /> Preview document
                </Button>
            )}
        </div>
    );

    if (mode !== 'amend' || amendments === undefined) {
        return summary;
    }

    return (
        <Tabs defaultValue="summary" className="gap-3">
            <TabsList aria-label="Earmark context" className="w-full">
                <TabsTrigger value="summary" className="flex-1">
                    Summary
                </TabsTrigger>
                <TabsTrigger value="history" className="flex-1">
                    History
                    <span className="tabular-nums">{amendments.total}</span>
                </TabsTrigger>
            </TabsList>
            <TabsContent value="summary">{summary}</TabsContent>
            <TabsContent value="history">
                <HistoryPanel
                    amendments={amendments}
                    clusterLabel={clusterLabel}
                />
            </TabsContent>
        </Tabs>
    );
}

/** Below 1024 px of content width: one line with the totals that opens the rail in a sheet. */
export function WorkspaceSummaryBar({
    mode,
    reconciliation,
    ...railProps
}: Omit<WorkspaceRailProps, 'variant'>) {
    return (
        <Sheet>
            <SheetTrigger asChild>
                <button
                    type="button"
                    className="bg-card hover:bg-foreground/[0.03] focus-ring flex w-full flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border px-4 py-3 text-left text-sm @5xl:hidden"
                >
                    <span>
                        <span className="text-muted-foreground">Lines </span>
                        <Money
                            centavos={reconciliation.lineTotal}
                            className="font-medium"
                        />
                    </span>
                    {mode === 'review' && (
                        <span>
                            <span className="text-muted-foreground">
                                Approved{' '}
                            </span>
                            <Money
                                centavos={reconciliation.approvedTotal}
                                className="font-medium"
                            />
                        </span>
                    )}
                    <ReconciliationStatus
                        reconciliation={reconciliation}
                        compact
                    />
                    <span className="text-muted-foreground ml-auto inline-flex items-center gap-1">
                        <PanelRight className="size-4" aria-hidden /> Summary
                    </span>
                </button>
            </SheetTrigger>
            <SheetContent className="w-full overflow-y-auto sm:max-w-md">
                <SheetHeader>
                    <SheetTitle>Summary</SheetTitle>
                    <SheetDescription>
                        Totals, budget, request details and the document
                        preview.
                    </SheetDescription>
                </SheetHeader>
                <div className="px-4 pb-6">
                    <WorkspaceRail
                        mode={mode}
                        reconciliation={reconciliation}
                        {...railProps}
                        variant="sheet"
                    />
                </div>
            </SheetContent>
        </Sheet>
    );
}
