import { Head, Link, router } from '@inertiajs/react';
import { useMemo } from 'react';
import { DecisionBadge } from '@/components/ceo/decision-badge';
import {
    createDataTableColumnHelper,
    DataTable,
    type TableQueryFilters,
} from '@/components/data-table';
import { QueueCardList } from '@/components/earmark/queue-card-list';
import Heading from '@/components/heading';
import { PrStatusBadge } from '@/components/pr-status-badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Money } from '@/components/ui-shared/money';
import { formatDisplayDate } from '@/lib/earmark/dates';
import { formatAmount, toCentavos } from '@/lib/earmark/money';
import { index, show } from '@/routes/ceo/purchase-requests';
import type { Paginated } from '@/types';
import type { CeoDecidedRow, CeoPendingRow } from '@/types/ceo';

type QueueTab = 'pending' | 'decided';

type Props = {
    tab: QueueTab;
    counts: { pending: number; decided: number };
    pending: Paginated<CeoPendingRow> | null;
    decided: Paginated<CeoDecidedRow> | null;
    filters: TableQueryFilters;
    departments: { id: number; name: string }[];
    ageWarningDays: number;
};

const decisionFilterOptions = [
    { value: 'approved', label: 'Approved' },
    { value: 'deferred', label: 'Deferred' },
];

const pendingColumns = createDataTableColumnHelper<CeoPendingRow>();
const decidedColumns = createDataTableColumnHelper<CeoDecidedRow>();

function AmountCell({ value }: { value: string }) {
    return <Money amount={value} className="block text-right" />;
}

function PurposeCell({ value }: { value: string | null }) {
    return (
        <span className="block truncate" title={value ?? undefined}>
            {value ?? '—'}
        </span>
    );
}

function ReviewLink({ id, prNumber }: { id: number; prNumber: string | null }) {
    return (
        <Link
            href={show.url(id)}
            className="text-primary font-medium underline-offset-4 hover:underline"
        >
            {prNumber ?? `#${id}`}
        </Link>
    );
}

export default function CeoPurchaseRequestQueue({
    tab,
    counts,
    pending,
    decided,
    filters,
    departments,
    ageWarningDays,
}: Props) {
    const departmentFilter = useMemo(
        () => ({
            id: 'department',
            label: 'Department',
            options: departments.map((department) => ({
                value: String(department.id),
                label: department.name,
            })),
        }),
        [departments],
    );

    const pendingTableColumns = useMemo(
        () => [
            pendingColumns.accessor('age_days', {
                size: 130,
                id: 'age',
                header: 'Age',
                cell: ({ row, getValue }) => (
                    <span className="inline-flex items-center gap-1.5 tabular-nums">
                        {getValue()} d
                        {row.original.is_overdue && (
                            <span
                                className="size-2 rounded-full bg-amber-500"
                                title={`Waiting ${ageWarningDays} or more working days`}
                            >
                                <span className="sr-only">
                                    Waiting {ageWarningDays} or more working
                                    days
                                </span>
                            </span>
                        )}
                    </span>
                ),
            }),
            pendingColumns.accessor('pr_number', {
                size: 140,
                header: 'PR #',
                cell: ({ row, getValue }) => (
                    <ReviewLink id={row.original.id} prNumber={getValue()} />
                ),
            }),
            pendingColumns.accessor('requester', {
                size: 160,
                header: 'Requester',
                enableSorting: false,
            }),
            pendingColumns.accessor('department', {
                size: 180,
                header: 'Department',
                enableSorting: false,
            }),
            pendingColumns.accessor('purpose', {
                header: 'Purpose',
                size: 150,
                enableSorting: false,
                fill: true,
                cell: ({ getValue }) => <PurposeCell value={getValue()} />,
            }),
            pendingColumns.accessor('estimated_total', {
                size: 150,
                header: 'Amount',
                cell: ({ getValue }) => <AmountCell value={getValue()} />,
            }),
        ],
        [ageWarningDays],
    );

    const decidedTableColumns = useMemo(
        () => [
            decidedColumns.accessor('pr_number', {
                size: 140,
                header: 'PR #',
                cell: ({ row, getValue }) => (
                    <ReviewLink id={row.original.id} prNumber={getValue()} />
                ),
            }),
            decidedColumns.accessor('decision', {
                size: 170,
                header: 'Decision',
                enableSorting: false,
                cell: ({ getValue }) => <DecisionBadge decision={getValue()} />,
            }),
            decidedColumns.accessor('decided_at', {
                size: 160,
                header: 'Decided',
                cell: ({ getValue }) => formatDisplayDate(getValue()),
            }),
            decidedColumns.accessor('department', {
                size: 150,
                header: 'Department',
                enableSorting: false,
                fill: true,
            }),
            decidedColumns.accessor('status', {
                size: 170,
                header: 'Now',
                cell: ({ getValue }) => <PrStatusBadge status={getValue()} />,
            }),
            decidedColumns.accessor('estimated_total', {
                size: 150,
                header: 'Amount',
                cell: ({ getValue }) => <AmountCell value={getValue()} />,
            }),
        ],
        [],
    );

    function switchTab(value: string): void {
        router.get(
            index.url(),
            { tab: value },
            { preserveScroll: true, replace: true },
        );
    }

    return (
        <>
            <Head title="PR approvals" />
            <div className="flex flex-1 flex-col gap-6 p-4">
                <Heading
                    title="PR approvals"
                    description="Approve purchase requests for BAC evaluation or defer them."
                />

                <Tabs value={tab} onValueChange={switchTab}>
                    <TabsList aria-label="Approval queues">
                        <TabsTrigger value="pending">
                            Awaiting decision
                            <span className="tabular-nums">
                                {counts.pending}
                            </span>
                        </TabsTrigger>
                        <TabsTrigger value="decided">
                            Decided
                            <span className="tabular-nums">
                                {counts.decided}
                            </span>
                        </TabsTrigger>
                    </TabsList>

                    <TabsContent value="pending">
                        {pending && (
                            <QueueCardList
                                visitUrl={index.url()}
                                filters={filters}
                                paginated={pending}
                                searchPlaceholder="PR #, earmark #, requester or purpose"
                                emptyMessage="Nothing is waiting for your decision."
                                cards={pending.data.map((row) => ({
                                    id: row.id,
                                    href: show.url(row.id),
                                    title: row.pr_number ?? `#${row.id}`,
                                    amount: formatAmount(
                                        toCentavos(row.estimated_total),
                                    ),
                                    detail: row.purpose,
                                    meta: (
                                        <>
                                            <span className="tabular-nums">
                                                {row.age_days} d waiting
                                                {row.is_overdue && ' · overdue'}
                                            </span>
                                            <span>{row.department}</span>
                                        </>
                                    ),
                                }))}
                            />
                        )}
                        {pending && (
                            <div className="hidden md:block">
                                <DataTable
                                    tableId="ceo-approvals-pending"
                                    visitUrl={index.url()}
                                    paginated={pending}
                                    columns={pendingTableColumns}
                                    filters={filters}
                                    searchPlaceholder="PR #, earmark #, requester, department or purpose"
                                    filterDefs={[departmentFilter]}
                                    initialPinning={{ start: ['age'] }}
                                    rowActions={(row) => [
                                        {
                                            label: 'Review',
                                            href: show.url(row.id),
                                        },
                                    ]}
                                    emptyMessage="Nothing is waiting for your decision. Requests appear here after the Budget Office approves the earmark."
                                    noResultsMessage="No requests match your filters."
                                />
                            </div>
                        )}
                    </TabsContent>

                    <TabsContent value="decided">
                        {decided && (
                            <QueueCardList
                                visitUrl={index.url()}
                                filters={filters}
                                paginated={decided}
                                searchPlaceholder="PR #, resolution # or requester"
                                emptyMessage="No decisions yet."
                                cards={decided.data.map((row) => ({
                                    id: row.id,
                                    href: show.url(row.id),
                                    title: row.pr_number ?? `#${row.id}`,
                                    amount: formatAmount(
                                        toCentavos(row.estimated_total),
                                    ),
                                    meta: (
                                        <>
                                            <DecisionBadge
                                                decision={row.decision}
                                            />
                                            <span>
                                                {formatDisplayDate(
                                                    row.decided_at,
                                                )}
                                            </span>
                                            {row.resolution_number && (
                                                <span>
                                                    {row.resolution_number}
                                                </span>
                                            )}
                                            <span>{row.department}</span>
                                        </>
                                    ),
                                }))}
                            />
                        )}
                        {decided && (
                            <div className="hidden md:block">
                                <DataTable
                                    tableId="ceo-approvals-decided"
                                    visitUrl={index.url()}
                                    paginated={decided}
                                    columns={decidedTableColumns}
                                    filters={filters}
                                    searchPlaceholder="PR #, resolution #, requester, department or purpose"
                                    filterDefs={[
                                        departmentFilter,
                                        {
                                            id: 'decision',
                                            label: 'Decision',
                                            options: decisionFilterOptions,
                                        },
                                    ]}
                                    initialPinning={{ start: ['pr_number'] }}
                                    rowActions={(row) => [
                                        {
                                            label: 'Open',
                                            href: show.url(row.id),
                                        },
                                    ]}
                                    emptyMessage="No decisions yet."
                                    noResultsMessage="No decisions match your filters."
                                />
                            </div>
                        )}
                    </TabsContent>
                </Tabs>
            </div>
        </>
    );
}

CeoPurchaseRequestQueue.layout = {
    breadcrumbs: [{ title: 'PR approvals', href: index() }],
};
