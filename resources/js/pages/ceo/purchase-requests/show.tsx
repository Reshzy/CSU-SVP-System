import { Deferred, Head, useForm } from '@inertiajs/react';
import { useState } from 'react';
import { ApproveDecisionDialog } from '@/components/ceo/approve-decision-dialog';
import { AttachmentsList } from '@/components/ceo/attachments-list';
import { DecisionBanner } from '@/components/ceo/decision-banner';
import { DecisionBar } from '@/components/ceo/decision-bar';
import { DeferDecisionDialog } from '@/components/ceo/defer-decision-dialog';
import { EarmarkSummary } from '@/components/ceo/earmark-summary';
import { KeyFigures } from '@/components/ceo/key-figures';
import { ReviewHeader, waitingLabel } from '@/components/ceo/review-header';
import { countItems, ItemsTable } from '@/components/earmark/items-table';
import {
    DepartmentBudgetCard,
    DepartmentBudgetSkeleton,
} from '@/components/earmark/rail/department-budget-card';
import { RailCard, RailRow } from '@/components/earmark/rail/rail-card';
import { PrTimeline } from '@/components/pr-timeline';
import { Skeleton } from '@/components/ui/skeleton';
import { SectionCard } from '@/components/ui-shared/section-card';
import { daysSince, formatDisplayDate } from '@/lib/earmark/dates';
import { toCentavos } from '@/lib/earmark/money';
import { index, update } from '@/routes/ceo/purchase-requests';
import type { CeoReviewProps } from '@/types/ceo';

function waitingStatus(props: CeoReviewProps): string {
    return [
        waitingLabel(daysSince(props.purchaseRequest.status_updated_at)),
        props.earmark.earmark_id && `Earmark ${props.earmark.earmark_id}`,
    ]
        .filter(Boolean)
        .join(' · ');
}

export default function CeoPurchaseRequestReview(props: CeoReviewProps) {
    const {
        purchaseRequest,
        earmark,
        decision,
        nextResolutionNumber,
        can,
        departmentBudget,
        activities,
    } = props;

    const [approveOpen, setApproveOpen] = useState(false);
    const [deferOpen, setDeferOpen] = useState(false);
    const approveForm = useForm({ decision: 'approve' });

    const title = purchaseRequest.pr_number ?? `#${purchaseRequest.id}`;
    const totalCentavos = toCentavos(purchaseRequest.estimated_total);
    const itemCount = countItems(purchaseRequest.items);

    function confirmApprove(): void {
        approveForm.post(update.url(purchaseRequest.id), {
            preserveScroll: true,
            onError: () => setApproveOpen(false),
        });
    }

    return (
        <>
            <Head title={`Review ${title}`} />
            <div className="@container flex flex-1 flex-col">
                <div className="mx-auto grid w-full max-w-[1400px] gap-6 px-4 py-6">
                    <div className="grid gap-4">
                        <ReviewHeader
                            purchaseRequest={purchaseRequest}
                            decision={decision}
                            isPending={can.decide}
                        />
                        {decision && <DecisionBanner decision={decision} />}
                        <KeyFigures
                            amount={purchaseRequest.estimated_total}
                            isPending={can.decide}
                            earmark={earmark}
                            departmentBudget={departmentBudget}
                        />
                    </div>

                    <div className="grid gap-8 @5xl:grid-cols-[minmax(0,1fr)_320px] @6xl:grid-cols-[minmax(0,1fr)_360px]">
                        <div className="grid min-w-0 content-start gap-6">
                            <SectionCard
                                id="section-earmark"
                                title="Earmark"
                                description="What the Budget Office approved and charged to the fund."
                            >
                                <EarmarkSummary
                                    earmark={earmark}
                                    approvedTotal={
                                        purchaseRequest.estimated_total
                                    }
                                    itemsTotal={purchaseRequest.items_total}
                                />
                            </SectionCard>

                            <SectionCard
                                id="section-purpose"
                                title="Purpose and justification"
                            >
                                <div className="grid gap-1">
                                    <h3 className="text-muted-foreground text-xs">
                                        Purpose
                                    </h3>
                                    <p className="text-sm break-words whitespace-pre-line">
                                        {purchaseRequest.purpose || '—'}
                                    </p>
                                </div>
                                <div className="grid gap-1">
                                    <h3 className="text-muted-foreground text-xs">
                                        Justification
                                    </h3>
                                    <p className="text-sm break-words whitespace-pre-line">
                                        {purchaseRequest.justification || '—'}
                                    </p>
                                </div>
                            </SectionCard>

                            <SectionCard
                                id="section-attachments"
                                title={`Attachments (${purchaseRequest.documents.length})`}
                            >
                                <AttachmentsList
                                    documents={purchaseRequest.documents}
                                />
                            </SectionCard>

                            <SectionCard
                                id="section-items"
                                title={`Items (${itemCount})`}
                                description="As requested by the department."
                            >
                                <ItemsTable
                                    items={purchaseRequest.items}
                                    total={purchaseRequest.items_total}
                                />
                            </SectionCard>
                        </div>

                        <aside aria-label="Request context">
                            <div className="grid gap-4 @5xl:sticky @5xl:top-4 @5xl:max-h-[calc(100vh-6rem)] @5xl:overflow-y-auto @5xl:pb-4">
                                <Deferred
                                    data="departmentBudget"
                                    fallback={<DepartmentBudgetSkeleton />}
                                >
                                    {departmentBudget ? (
                                        <DepartmentBudgetCard
                                            budget={departmentBudget}
                                            approvedTotal={totalCentavos}
                                            estimatedTotal={totalCentavos}
                                        />
                                    ) : (
                                        <DepartmentBudgetSkeleton />
                                    )}
                                </Deferred>

                                <RailCard title="Request">
                                    <dl className="grid gap-2">
                                        <RailRow label="Requester">
                                            {purchaseRequest.requester?.name ??
                                                '—'}
                                        </RailRow>
                                        <RailRow label="Department">
                                            {purchaseRequest.department?.name ??
                                                '—'}
                                        </RailRow>
                                        <RailRow label="Submitted">
                                            {formatDisplayDate(
                                                purchaseRequest.submitted_at ??
                                                    purchaseRequest.created_at,
                                            )}
                                        </RailRow>
                                        <RailRow label="Date needed">
                                            {formatDisplayDate(
                                                purchaseRequest.date_needed,
                                            )}
                                        </RailRow>
                                    </dl>
                                </RailCard>

                                <section
                                    aria-labelledby="activity-heading"
                                    className="grid gap-2"
                                >
                                    <h3
                                        id="activity-heading"
                                        className="eyebrow text-muted-foreground"
                                    >
                                        Activity
                                    </h3>
                                    <Deferred
                                        data="activities"
                                        fallback={<ActivitySkeleton />}
                                    >
                                        {activities ? (
                                            <PrTimeline
                                                activities={activities}
                                            />
                                        ) : (
                                            <ActivitySkeleton />
                                        )}
                                    </Deferred>
                                </section>
                            </div>
                        </aside>
                    </div>
                </div>

                {can.decide && (
                    <DecisionBar
                        status={waitingStatus(props)}
                        processing={approveForm.processing}
                        onDefer={() => setDeferOpen(true)}
                        onApprove={() => setApproveOpen(true)}
                    />
                )}
            </div>

            {can.decide && (
                <>
                    <ApproveDecisionDialog
                        open={approveOpen}
                        onOpenChange={setApproveOpen}
                        processing={approveForm.processing}
                        onConfirm={confirmApprove}
                        summary={{
                            prNumber: purchaseRequest.pr_number,
                            department:
                                purchaseRequest.department?.name ?? null,
                            amount: purchaseRequest.estimated_total,
                            earmarkId: earmark.earmark_id,
                            fund: earmark.fund,
                            nextResolutionNumber,
                        }}
                    />
                    <DeferDecisionDialog
                        open={deferOpen}
                        onOpenChange={setDeferOpen}
                        purchaseRequestId={purchaseRequest.id}
                        releasedAmount={purchaseRequest.items_total}
                    />
                </>
            )}
        </>
    );
}

function ActivitySkeleton() {
    return (
        <div
            className="grid gap-3 rounded-lg border p-4"
            aria-busy="true"
            aria-label="Loading activity"
        >
            {[0, 1, 2].map((row) => (
                <Skeleton key={row} className="h-10 w-full" />
            ))}
        </div>
    );
}

CeoPurchaseRequestReview.layout = {
    breadcrumbs: [{ title: 'PR approvals', href: index() }],
};
