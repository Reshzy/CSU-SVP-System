import { Head, router } from '@inertiajs/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
    AmendActionBar,
    ReviewActionBar,
    StatusText,
} from '@/components/earmark/action-bar';
import type { DraftStatus } from '@/components/earmark/action-bar';
import { ApproveDialog } from '@/components/earmark/dialogs/approve-dialog';
import { DeferDialog } from '@/components/earmark/dialogs/defer-dialog';
import { LeaveGuardDialog } from '@/components/earmark/dialogs/leave-guard-dialog';
import { ReviewChangesSheet } from '@/components/earmark/dialogs/review-changes-sheet';
import { ErrorSummary, focusField } from '@/components/earmark/error-summary';
import { DocumentPreviewDialog } from '@/components/earmark/rail/document-preview-card';
import type { Reconciliation } from '@/components/earmark/rail/reconciliation-card';
import {
    WorkspaceRail,
    WorkspaceSummaryBar,
} from '@/components/earmark/rail/workspace-rail';
import { DecisionSection } from '@/components/earmark/sections/decision-section';
import { EarmarkDetailsSection } from '@/components/earmark/sections/earmark-details-section';
import { FundingSection } from '@/components/earmark/sections/funding-section';
import { ObjectOfExpendituresSection } from '@/components/earmark/sections/object-of-expenditures-section';
import { EarmarkWorkspaceContext } from '@/components/earmark/workspace-context';
import { WorkspaceHeader } from '@/components/earmark/workspace-header';
import type { EarmarkWorkspaceContextValue } from '@/components/earmark/workspace-context';
import { Button } from '@/components/ui/button';
import { SectionCard } from '@/components/ui-shared/section-card';
import type { SectionStatus } from '@/components/ui-shared/section-card';
import { useEarmarkPreview } from '@/hooks/use-earmark-preview';
import { usePrecognitiveForm } from '@/hooks/use-precognitive-form';
import { useUnsavedChangesGuard } from '@/hooks/use-unsaved-changes-guard';
import { pendingAmendmentChanges } from '@/lib/earmark/amendment-diff';
import { formatSavedAt } from '@/lib/earmark/dates';
import { downloadDraftExport } from '@/lib/earmark/draft-export';
import { fieldLabel, fieldOrder, sectionOf } from '@/lib/earmark/fields';
import type { SectionKey } from '@/lib/earmark/fields';
import { formatFundingSource } from '@/lib/earmark/funding-source';
import { toCentavos } from '@/lib/earmark/money';
import {
    hasAmounts,
    normalizeRows,
    stripKeys,
    sumCentavos,
    withKeys,
} from '@/lib/earmark/ooe';
import { validateEarmark } from '@/lib/earmark/schema';
import type { WorkspaceFormData } from '@/lib/earmark/schema';
import {
    amendEarmark,
    draft,
    earmarkDraftExport,
    earmarkPreview,
    exportEarmark,
    index,
    update,
} from '@/routes/budget/purchase-requests';
import type { EarmarkWorkspaceProps } from '@/types/earmark';

const DEFAULT_LEGAL_BASIS = 'Section 86 of RA 9184';

/** Top-level fields that get live server (Precognition) validation on blur. */
const PRECOGNITIVE_FIELDS = new Set<string>([
    'fund_details',
    'procurement_type',
    'legal_basis',
    'earmark_programs_activities',
    'earmark_responsibility_center',
    'earmark_date_to',
    'remarks',
    'amendment_reason',
]);

const SECTIONS: { key: SectionKey; title: string; description: string }[] = [
    {
        key: 'funding',
        title: 'Funding',
        description:
            'Which fund the earmark is charged to and what is procured.',
    },
    {
        key: 'ooe',
        title: 'Object of expenditures',
        description: 'The account lines and the total they add up to.',
    },
    {
        key: 'details',
        title: 'Earmark details',
        description: 'Header text printed on the earmark.',
    },
    {
        key: 'decision',
        title: 'Decision',
        description: 'Written last, when you know what you are approving.',
    },
];

function sortedKeys(errors: Record<string, string | undefined>): string[] {
    return Object.keys(errors)
        .filter((key) => errors[key])
        .sort((a, b) => fieldOrder(a) - fieldOrder(b));
}

export default function EarmarkWorkspace({
    mode,
    purchaseRequest,
    form: initialForm,
    options,
    suggestions,
    departmentBudget,
    activities,
    approval,
    amendments,
    can,
}: EarmarkWorkspaceProps) {
    const isReview = mode === 'review';
    const lockedByStatus = !isReview && !can.amend;

    function toPayload(data: WorkspaceFormData) {
        const { amendment_reason: amendmentReason, ...fields } = data;

        return {
            ...fields,
            earmark_object_expenditures: stripKeys(
                data.earmark_object_expenditures,
            ),
            ...(isReview ? {} : { amendment_reason: amendmentReason }),
        };
    }

    const form = usePrecognitiveForm<WorkspaceFormData>(
        isReview ? 'put' : 'patch',
        isReview
            ? update.url(purchaseRequest.id)
            : amendEarmark.url(purchaseRequest.id),
        {
            ...initialForm,
            legal_basis:
                initialForm.legal_basis ??
                (isReview ? DEFAULT_LEGAL_BASIS : null),
            earmark_object_expenditures: withKeys(
                initialForm.earmark_object_expenditures,
            ),
            amendment_reason: '',
        },
        { payload: toPayload },
    );

    const [touched, setTouched] = useState<Set<string>>(() => new Set());
    const [revealAll, setRevealAll] = useState(false);
    const [approveOpen, setApproveOpen] = useState(false);
    const [deferOpen, setDeferOpen] = useState(false);
    const [previewOpen, setPreviewOpen] = useState(false);
    const [reviewOpen, setReviewOpen] = useState(false);
    /** Last saved amendable values, the baseline for "Review changes". */
    const [savedEarmark, setSavedEarmark] = useState(initialForm);
    const [draftStatus, setDraftStatus] = useState<DraftStatus>('idle');
    const draftInFlight = useRef(false);
    const queuedDraft = useRef<{ after?: () => void } | null>(null);
    const summaryRef = useRef<HTMLDivElement>(null);

    const guard = useUnsavedChangesGuard(form.isDirty && !lockedByStatus);
    const payload = useMemo(() => toPayload(form.data), [form.data]);
    const preview = useEarmarkPreview(
        earmarkPreview.url(purchaseRequest.id),
        payload,
    );

    const pendingChanges = useMemo(
        () =>
            isReview
                ? []
                : pendingAmendmentChanges(
                      savedEarmark,
                      {
                          ...form.data,
                          earmark_object_expenditures: stripKeys(
                              form.data.earmark_object_expenditures,
                          ),
                      },
                      purchaseRequest.estimated_total,
                  ),
        [isReview, savedEarmark, form.data, purchaseRequest.estimated_total],
    );

    function clusterLabel(code: string): string {
        return (
            options.fundClusters.find((cluster) => cluster.value === code)
                ?.label ?? code
        );
    }

    const clientErrors = useMemo(
        () => validateEarmark(form.data, mode, options.earmarkStartDate),
        [form.data, mode, options.earmarkStartDate],
    );

    const serverErrors = form.errors as Record<string, string | undefined>;
    const visibleErrors: Record<string, string | undefined> = {};

    for (const [key, message] of Object.entries(clientErrors)) {
        if (revealAll || touched.has(key)) {
            visibleErrors[key] = message;
        }
    }

    for (const [key, message] of Object.entries(serverErrors)) {
        if (message) {
            visibleErrors[key] = message;
        }
    }

    const rows = form.data.earmark_object_expenditures;
    const reconciliation: Reconciliation = {
        lineTotal: sumCentavos(rows),
        // Amend mirrors AmendEarmark: the total follows the lines only when they add up to more than zero.
        approvedTotal: isReview
            ? toCentavos(form.data.approved_budget_total)
            : sumCentavos(rows) > 0
              ? sumCentavos(rows)
              : toCentavos(purchaseRequest.estimated_total),
        estimatedTotal: toCentavos(purchaseRequest.estimated_total),
        hasLineAmounts: hasAmounts(rows),
    };

    function focusSummary(): void {
        window.requestAnimationFrame(() => summaryRef.current?.focus());
    }

    function revealErrors(): void {
        setRevealAll(true);
        focusSummary();
    }

    const setField: EarmarkWorkspaceContextValue['setField'] = (
        field,
        value,
    ) => {
        form.setData(field, value as never);

        const stale = Object.keys(serverErrors).filter(
            (key) =>
                key === field ||
                key.startsWith(`${String(field)}.`) ||
                (field === 'earmark_object_expenditures' &&
                    key === 'approved_budget_total'),
        );

        if (stale.length > 0) {
            form.clearErrors(...(stale as never[]));
        }
    };

    function touch(errorKey: string): void {
        setTouched((current) =>
            current.has(errorKey) ? current : new Set(current).add(errorKey),
        );

        if (PRECOGNITIVE_FIELDS.has(errorKey) && !lockedByStatus) {
            form.validate(errorKey as keyof WorkspaceFormData);
        }
    }

    function sectionStatus(section: SectionKey): SectionStatus {
        const shown = sortedKeys(visibleErrors).filter(
            (key) => sectionOf(key) === section,
        );

        if (shown.length > 0) {
            return { state: 'attention', count: shown.length };
        }

        const pending = Object.keys(clientErrors).filter(
            (key) => sectionOf(key) === section,
        );

        return pending.length > 0
            ? { state: 'incomplete', count: pending.length }
            : { state: 'complete' };
    }

    function focusSection(section: SectionKey): void {
        const first = [
            ...sortedKeys(visibleErrors),
            ...sortedKeys(clientErrors),
        ].find((key) => sectionOf(key) === section);

        if (first) {
            setTouched((current) => new Set(current).add(first));
            focusField(first);
        }
    }

    function requestApprove(): void {
        if (!can.approve || form.processing) {
            return;
        }

        if (Object.keys(clientErrors).length > 0) {
            revealErrors();

            return;
        }

        setApproveOpen(true);
    }

    function confirmApprove(): void {
        form.transform(toPayload);
        form.put(update.url(purchaseRequest.id), {
            preserveScroll: true,
            onError: () => {
                setApproveOpen(false);
                revealErrors();
            },
        });
    }

    function saveDraft(after?: () => void): void {
        if (!can.saveDraft) {
            return;
        }

        if (draftInFlight.current) {
            // Serialize saves; the last request wins.
            queuedDraft.current = { after };

            return;
        }

        const snapshot = form.data;

        draftInFlight.current = true;
        setDraftStatus('saving');

        router.patch(draft.url(purchaseRequest.id), toPayload(snapshot), {
            preserveState: true,
            preserveScroll: true,
            only: ['purchaseRequest'],
            onSuccess: () => {
                form.setDefaults(snapshot);
                setDraftStatus('saved');
                after?.();
            },
            onError: (errors) => {
                form.setError(errors as never);
                setDraftStatus('error');
                revealErrors();
            },
            onNetworkError: () => {
                setDraftStatus('error');

                return false;
            },
            onHttpException: () => {
                setDraftStatus('error');

                return false;
            },
            onFinish: () => {
                draftInFlight.current = false;

                const queued = queuedDraft.current;

                queuedDraft.current = null;

                if (queued) {
                    saveDraft(queued.after);
                }
            },
        });
    }

    async function downloadDraft(): Promise<void> {
        const result = await downloadDraftExport(
            earmarkDraftExport.url(purchaseRequest.id),
            payload,
        );

        if (result === 'invalid') {
            toast.error(
                'Fix the highlighted fields before downloading a draft.',
            );
            revealErrors();
        } else if (result === 'failed') {
            toast.error(
                "Couldn't create the draft. The earmark template may be missing on the server.",
            );
        }
    }

    /** Opens the review-changes sheet; saving from the sheet is the confirmation. */
    function reviewAmendment(): void {
        if (!can.amend || form.processing || pendingChanges.length === 0) {
            return;
        }

        // The reason is checked inside the sheet; anything else must be fixed first.
        const blocking = Object.keys(clientErrors).filter(
            (key) => key !== 'amendment_reason',
        );

        if (blocking.length > 0) {
            revealErrors();

            return;
        }

        setReviewOpen(true);
    }

    function editReason(): void {
        setReviewOpen(false);
        setTouched((current) => new Set(current).add('amendment_reason'));
        window.requestAnimationFrame(() => focusField('amendment_reason'));
    }

    function saveAmendment(): void {
        if (!can.amend || form.processing) {
            return;
        }

        form.transform(toPayload);
        form.patch(amendEarmark.url(purchaseRequest.id), {
            preserveScroll: true,
            onSuccess: () => {
                const saved = { ...form.data, amendment_reason: '' };

                form.setData(saved);
                form.setDefaults(saved);
                setSavedEarmark({
                    ...saved,
                    earmark_object_expenditures: stripKeys(
                        saved.earmark_object_expenditures,
                    ),
                });
                setReviewOpen(false);
                setTouched(new Set());
                setRevealAll(false);
            },
            onError: () => {
                setReviewOpen(false);
                revealErrors();
            },
        });
    }

    useEffect(() => {
        if (!isReview) {
            return;
        }

        function onKeyDown(event: KeyboardEvent): void {
            if (
                !(event.ctrlKey || event.metaKey) ||
                approveOpen ||
                deferOpen ||
                guard.blockedVisit
            ) {
                return;
            }

            if (event.key.toLowerCase() === 's') {
                event.preventDefault();
                saveDraft();
            } else if (event.key === 'Enter') {
                event.preventDefault();
                requestApprove();
            }
        }

        window.addEventListener('keydown', onKeyDown);

        return () => window.removeEventListener('keydown', onKeyDown);
    });

    const summaryErrors = sortedKeys(visibleErrors).map((key) => ({
        key,
        message: visibleErrors[key] as string,
    }));

    const approveBlockers = sortedKeys(clientErrors).map(
        (key) => `${fieldLabel(key)}: ${clientErrors[key]}`,
    );

    let status;

    if (draftStatus === 'saving') {
        status = <StatusText>Saving…</StatusText>;
    } else if (draftStatus === 'error') {
        status = (
            <StatusText tone="error">
                Couldn&apos;t save draft —{' '}
                <Button
                    type="button"
                    variant="link"
                    size="sm"
                    onClick={() => saveDraft()}
                >
                    Retry
                </Button>
            </StatusText>
        );
    } else if (!isReview && pendingChanges.length > 0) {
        status = (
            <StatusText tone="dirty">
                ● {pendingChanges.length}{' '}
                {pendingChanges.length === 1 ? 'field' : 'fields'} changed ·{' '}
                <Button
                    type="button"
                    variant="link"
                    size="sm"
                    className="h-auto p-0"
                    onClick={reviewAmendment}
                >
                    Review changes
                </Button>
            </StatusText>
        );
    } else if (form.isDirty) {
        status = <StatusText tone="dirty">● Unsaved changes</StatusText>;
    } else if (isReview && purchaseRequest.draft_saved_at) {
        status = (
            <StatusText>
                Draft saved {formatSavedAt(purchaseRequest.draft_saved_at)}
            </StatusText>
        );
    } else {
        status = <StatusText>No changes</StatusText>;
    }

    const context: EarmarkWorkspaceContextValue = {
        mode,
        readOnly: lockedByStatus || form.processing,
        data: form.data,
        setField,
        errors: visibleErrors,
        touch,
        purchaseRequest,
        options,
        suggestions,
    };

    const railProps = {
        mode,
        reconciliation,
        purchaseRequest,
        departmentBudget,
        activities,
        preview,
        onOpenPreview: () => setPreviewOpen(true),
        amendments,
        clusterLabel,
    };

    const title = isReview
        ? `Earmark review · ${purchaseRequest.pr_number}`
        : `Earmark ${purchaseRequest.earmark_id}`;

    return (
        <>
            <Head title={title} />
            <EarmarkWorkspaceContext.Provider value={context}>
                <div className="@container flex flex-1 flex-col">
                    <div className="mx-auto grid w-full max-w-[1400px] gap-6 px-4 py-6">
                        <div className="grid gap-4">
                            <WorkspaceHeader
                                mode={mode}
                                purchaseRequest={purchaseRequest}
                                approval={approval}
                                canAmend={can.amend}
                            />
                            <WorkspaceSummaryBar {...railProps} />
                        </div>

                        <div className="grid gap-8 @5xl:grid-cols-[minmax(0,1fr)_320px] @6xl:grid-cols-[minmax(0,1fr)_360px]">
                            <form
                                noValidate
                                aria-label={title}
                                className="grid min-w-0 content-start gap-6"
                                onSubmit={(event) => event.preventDefault()}
                            >
                                <ErrorSummary
                                    errors={summaryErrors}
                                    summaryRef={summaryRef}
                                />
                                {SECTIONS.map((section, position) => (
                                    <SectionCard
                                        key={section.key}
                                        id={`section-${section.key}`}
                                        step={position + 1}
                                        title={section.title}
                                        description={section.description}
                                        status={
                                            lockedByStatus
                                                ? { state: 'none' }
                                                : sectionStatus(section.key)
                                        }
                                        onStatusClick={() =>
                                            focusSection(section.key)
                                        }
                                    >
                                        {section.key === 'funding' && (
                                            <FundingSection />
                                        )}
                                        {section.key === 'ooe' && (
                                            <ObjectOfExpendituresSection />
                                        )}
                                        {section.key === 'details' && (
                                            <EarmarkDetailsSection />
                                        )}
                                        {section.key === 'decision' && (
                                            <DecisionSection />
                                        )}
                                    </SectionCard>
                                ))}
                            </form>

                            <aside
                                className="hidden @5xl:block"
                                aria-label="Earmark summary"
                            >
                                <div className="sticky top-4 max-h-[calc(100vh-6rem)] overflow-y-auto pb-4">
                                    <WorkspaceRail
                                        {...railProps}
                                        variant="column"
                                    />
                                </div>
                            </aside>
                        </div>
                    </div>

                    {isReview ? (
                        <ReviewActionBar
                            status={status}
                            canDefer={can.defer}
                            canSaveDraft={can.saveDraft}
                            canApprove={can.approve}
                            draftSaving={draftStatus === 'saving'}
                            processing={form.processing}
                            approveBlockers={approveBlockers}
                            onDefer={() => setDeferOpen(true)}
                            onSaveDraft={() => saveDraft()}
                            onOpenPreview={() => setPreviewOpen(true)}
                            onDownloadDraft={() => void downloadDraft()}
                            onApprove={requestApprove}
                        />
                    ) : (
                        <AmendActionBar
                            status={status}
                            canAmend={can.amend}
                            canExport={can.export}
                            exportUrl={exportEarmark.url(purchaseRequest.id)}
                            isDirty={pendingChanges.length > 0}
                            processing={form.processing}
                            onSave={reviewAmendment}
                        />
                    )}
                </div>
            </EarmarkWorkspaceContext.Provider>

            {isReview && (
                <ApproveDialog
                    open={approveOpen}
                    onOpenChange={setApproveOpen}
                    processing={form.processing}
                    onConfirm={confirmApprove}
                    summary={{
                        prNumber: purchaseRequest.pr_number,
                        department: purchaseRequest.department?.name ?? null,
                        approvedTotal: reconciliation.approvedTotal,
                        lineCount: normalizeRows(rows).length,
                        fund: formatFundingSource(
                            form.data.fund_cluster_code,
                            form.data.fund_details,
                        ),
                        validFrom: options.earmarkStartDate,
                        validTo: form.data.earmark_date_to,
                        nextEarmarkNumber: options.nextEarmarkNumber,
                    }}
                />
            )}
            {can.defer && (
                <DeferDialog
                    open={deferOpen}
                    onOpenChange={setDeferOpen}
                    purchaseRequestId={purchaseRequest.id}
                    releasedAmount={purchaseRequest.items_total}
                />
            )}
            {!isReview && can.amend && (
                <ReviewChangesSheet
                    open={reviewOpen}
                    onOpenChange={setReviewOpen}
                    changes={pendingChanges}
                    reason={form.data.amendment_reason}
                    clusterLabel={clusterLabel}
                    processing={form.processing}
                    onConfirm={saveAmendment}
                    onEditReason={editReason}
                />
            )}
            <DocumentPreviewDialog
                open={previewOpen}
                onOpenChange={setPreviewOpen}
                state={preview}
                hasNumber={purchaseRequest.earmark_id !== null}
            />
            <LeaveGuardDialog
                open={guard.blockedVisit !== null}
                onStay={guard.stay}
                onLeave={guard.leave}
                onSaveAndLeave={
                    can.saveDraft ? () => saveDraft(guard.leave) : undefined
                }
            />
        </>
    );
}

EarmarkWorkspace.layout = {
    breadcrumbs: [{ title: 'Earmarks', href: index() }],
};
