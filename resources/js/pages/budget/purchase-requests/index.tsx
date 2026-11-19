import { Head, Link, router } from '@inertiajs/react';
import { useMemo } from 'react';
import {
    createDataTableColumnHelper,
    DataTable,
    type TableQueryFilters,
} from '@/components/data-table';
import { QueueCardList } from '@/components/earmark/queue-card-list';
import Heading from '@/components/heading';
import { PrStatusBadge } from '@/components/pr-status-badge';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
    amend,
    edit,
    exportEarmark,
    index,
} from '@/routes/budget/purchase-requests';
import type { Paginated } from '@/types';

type QueueTab = 'pending' | 'earmarked';

type BaseRow = {
    id: number;
    pr_number: string | null;
    pr_title: string | null;
    purpose: string | null;
    status: string;
    estimated_total: string;
    requester: string | null;
    department: string | null;
};

type PendingRow = BaseRow & {
    age_days: number;
    is_overdue: boolean;
    draft_saved_at: string | null;
};

type EarmarkedRow = BaseRow & {
    earmark_id: string;
    earmarked_on: string | null;
    last_amended_at: string | null;
};

type Props = {
    tab: QueueTab;
    counts: { pending: number; earmarked: number };
    pending: Paginated<PendingRow> | null;
    earmarked: Paginated<EarmarkedRow> | null;
    filters: TableQueryFilters;
    departments: { id: number; name: string }[];
    ageWarningDays: number;
};

const money = new Intl.NumberFormat('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
});

const shortDate = new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
});

function formatDate(value: string | null): string {
    return value ? shortDate.format(new Date(value)) : '—';
}

const statusFilterOptions = [
    { value: 'active', label: 'Active' },
    { value: 'completed', label: 'Completed' },
    { value: 'closed', label: 'Deferred / cancelled' },
    { value: 'all', label: 'All' },
];

const pendingColumns = createDataTableColumnHelper<PendingRow>();
const earmarkedColumns = createDataTableColumnHelper<EarmarkedRow>();

function AmountCell({ value }: { value: string }) {
    return (
        <span className="block text-right tabular-nums">
            {money.format(Number(value))}
        </span>
    );
}

function PurposeCell({ value }: { value: string | null }) {
    return (
        <span className="block truncate" title={value ?? undefined}>
            {value ?? '—'}
        </span>
    );
}

export default function EarmarkQueuePage({
    tab,
    counts,
    pending,
    earmarked,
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
                header: 'PR #',
                cell: ({ row, getValue }) => (
                    <span className="inline-flex items-center gap-2">
                        <Link
                            href={edit.url(row.original.id)}
                            className="text-primary font-medium underline-offset-4 hover:underline"
                        >
                            {getValue() ?? `#${row.original.id}`}
                        </Link>
                        {row.original.draft_saved_at && (
                            <Badge
                                variant="secondary"
                                title={`Draft saved ${formatDate(row.original.draft_saved_at)}`}
                            >
                                Draft
                            </Badge>
                        )}
                    </span>
                ),
            }),
            pendingColumns.accessor('requester', {
                header: 'Requester',
                enableSorting: false,
            }),
            pendingColumns.accessor('department', {
                header: 'Department',
                enableSorting: false,
            }),
            pendingColumns.accessor('purpose', {
                header: 'Purpose',
                enableSorting: false,
                fill: true,
                cell: ({ getValue }) => <PurposeCell value={getValue()} />,
            }),
            pendingColumns.accessor('estimated_total', {
                header: 'Amount',
                cell: ({ getValue }) => <AmountCell value={getValue()} />,
            }),
        ],
        [ageWarningDays],
    );

    const earmarkedTableColumns = useMemo(
        () => [
            earmarkedColumns.accessor('earmark_id', {
                header: 'Earmark #',
                cell: ({ row, getValue }) => (
                    <Link
                        href={amend.url(row.original.id)}
                        className="text-primary font-medium underline-offset-4 hover:underline"
                    >
                        {getValue()}
                    </Link>
                ),
            }),
            earmarkedColumns.accessor('pr_number', { header: 'PR #' }),
            earmarkedColumns.accessor('department', {
                header: 'Department',
                enableSorting: false,
            }),
            earmarkedColumns.accessor('status', {
                header: 'Status',
                cell: ({ getValue }) => <PrStatusBadge status={getValue()} />,
            }),
            earmarkedColumns.accessor('estimated_total', {
                header: 'Approved total',
                cell: ({ getValue }) => <AmountCell value={getValue()} />,
            }),
            earmarkedColumns.accessor('earmarked_on', {
                header: 'Earmarked on',
                cell: ({ getValue }) => formatDate(getValue()),
            }),
            earmarkedColumns.accessor('last_amended_at', {
                header: 'Last amended',
                enableSorting: false,
                cell: ({ getValue }) => formatDate(getValue()),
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
            <Head title="Earmarks" />
            <div className="flex flex-1 flex-col gap-6 p-4">
                <Heading
                    title="Earmarks"
                    description="Review purchase requests and issue earmarks."
                />

                <Tabs value={tab} onValueChange={switchTab}>
                    <TabsList aria-label="Earmark queues">
                        <TabsTrigger value="pending">
                            Pending
                            <span className="tabular-nums">
                                {counts.pending}
                            </span>
                        </TabsTrigger>
                        <TabsTrigger value="earmarked">
                            Earmarked
                            <span className="tabular-nums">
                                {counts.earmarked}
                            </span>
                        </TabsTrigger>
                    </TabsList>

                    <TabsContent value="pending">
                        {pending && (
                            <QueueCardList
                                visitUrl={index.url()}
                                filters={filters}
                                paginated={pending}
                                searchPlaceholder="PR #, requester or purpose"
                                emptyMessage="No requests are waiting for an earmark."
                                cards={pending.data.map((row) => ({
                                    id: row.id,
                                    href: edit.url(row.id),
                                    title: row.pr_number ?? `#${row.id}`,
                                    amount: money.format(
                                        Number(row.estimated_total),
                                    ),
                                    detail: row.purpose,
                                    meta: (
                                        <>
                                            <span className="tabular-nums">
                                                {row.age_days} d waiting
                                                {row.is_overdue && ' · overdue'}
                                            </span>
                                            <span>{row.department}</span>
                                            {row.draft_saved_at && (
                                                <Badge variant="secondary">
                                                    Draft
                                                </Badge>
                                            )}
                                        </>
                                    ),
                                }))}
                            />
                        )}
                        {pending && (
                            <div className="hidden md:block">
                                <DataTable
                                    tableId="earmark-queue-pending"
                                    visitUrl={index.url()}
                                    paginated={pending}
                                    columns={pendingTableColumns}
                                    filters={filters}
                                    searchPlaceholder="PR #, requester, department or purpose"
                                    filterDefs={[departmentFilter]}
                                    initialPinning={{ start: ['age'] }}
                                    rowActions={(row) => [
                                        {
                                            label: 'Review',
                                            href: edit.url(row.id),
                                        },
                                    ]}
                                    emptyMessage="No requests are waiting for an earmark. New requests appear here when the Supply Office activates them."
                                    noResultsMessage="No requests match your filters."
                                />
                            </div>
                        )}
                    </TabsContent>

                    <TabsContent value="earmarked">
                        {earmarked && (
                            <QueueCardList
                                visitUrl={index.url()}
                                filters={filters}
                                paginated={earmarked}
                                searchPlaceholder="Earmark # or PR #"
                                emptyMessage="No earmarks match."
                                cards={earmarked.data.map((row) => ({
                                    id: row.id,
                                    href: amend.url(row.id),
                                    title: row.earmark_id,
                                    amount: money.format(
                                        Number(row.estimated_total),
                                    ),
                                    meta: (
                                        <>
                                            <span>{row.pr_number}</span>
                                            <span>{row.department}</span>
                                            <PrStatusBadge
                                                status={row.status}
                                            />
                                        </>
                                    ),
                                }))}
                            />
                        )}
                        {earmarked && (
                            <div className="hidden md:block">
                                <DataTable
                                    tableId="earmark-queue-earmarked"
                                    visitUrl={index.url()}
                                    paginated={earmarked}
                                    columns={earmarkedTableColumns}
                                    filters={filters}
                                    searchPlaceholder="Earmark #, PR #, requester or department"
                                    filterDefs={[
                                        departmentFilter,
                                        {
                                            id: 'status',
                                            label: 'Status',
                                            options: statusFilterOptions,
                                        },
                                    ]}
                                    initialPinning={{ start: ['earmark_id'] }}
                                    rowActions={(row) => [
                                        {
                                            label: 'Open',
                                            href: amend.url(row.id),
                                        },
                                        {
                                            label: 'Export',
                                            onClick: () => {
                                                window.location.href =
                                                    exportEarmark.url(row.id);
                                            },
                                        },
                                    ]}
                                    emptyMessage="No earmarked requests yet."
                                    noResultsMessage="No earmarks match your filters."
                                />
                            </div>
                        )}
                    </TabsContent>
                </Tabs>
            </div>
        </>
    );
}

EarmarkQueuePage.layout = {
    breadcrumbs: [{ title: 'Earmarks', href: index() }],
};
