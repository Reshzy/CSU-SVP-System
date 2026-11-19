import { Head, router, useForm } from '@inertiajs/react';
import { Plus, Trash2 } from 'lucide-react';
import { useMemo } from 'react';
import Heading from '@/components/heading';
import InputError from '@/components/input-error';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { usePrecognitiveForm } from '@/hooks/use-precognitive-form';
import { earmarkSchema, zodIssuesToFormErrors } from '@/lib/schemas';
import {
    amendEarmark,
    draft,
    exportEarmark,
    index,
    reject,
    update,
} from '@/routes/budget/purchase-requests';
import type {
    EarmarkWorkspaceProps,
    FundClusterCode,
    ObjectOfExpenditureRow,
    ProcurementType,
} from '@/types/earmark';

const peso = new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency: 'PHP',
});

function toCentavos(amount: string | null): number {
    const cleaned = (amount ?? '').replace(/,/g, '').trim();

    if (cleaned === '' || Number.isNaN(Number(cleaned))) {
        return 0;
    }

    const [whole, fraction = ''] = cleaned.split('.');

    return Number(whole) * 100 + Number(fraction.padEnd(2, '0').slice(0, 2));
}

const emptyRow: ObjectOfExpenditureRow = {
    code: null,
    description: null,
    amount: null,
};

export default function BudgetPurchaseRequestEdit({
    mode,
    purchaseRequest,
    form: initialForm,
    options,
    can,
}: EarmarkWorkspaceProps) {
    const isAmend = mode === 'amend';

    const form = usePrecognitiveForm(
        isAmend ? 'patch' : 'put',
        isAmend
            ? amendEarmark.url(purchaseRequest.id)
            : update.url(purchaseRequest.id),
        {
            ...initialForm,
            legal_basis: initialForm.legal_basis ?? 'Section 86 of RA 9184',
            earmark_object_expenditures:
                initialForm.earmark_object_expenditures.length > 0
                    ? initialForm.earmark_object_expenditures
                    : [emptyRow],
            amendment_reason: '',
        },
    );

    const deferForm = useForm({ rejection_reason: '', remarks: '' });

    const lineTotal = useMemo(
        () =>
            form.data.earmark_object_expenditures.reduce(
                (sum, row) => sum + toCentavos(row.amount),
                0,
            ),
        [form.data.earmark_object_expenditures],
    );

    function setRow(
        index: number,
        field: keyof ObjectOfExpenditureRow,
        value: string,
    ): void {
        form.setData(
            'earmark_object_expenditures',
            form.data.earmark_object_expenditures.map((row, rowIndex) =>
                rowIndex === index ? { ...row, [field]: value } : row,
            ),
        );
    }

    function approve(): void {
        const parsed = earmarkSchema.safeParse(form.data);

        if (!parsed.success) {
            form.setError(zodIssuesToFormErrors(parsed.error));

            return;
        }

        form.put(update.url(purchaseRequest.id), { preserveScroll: true });
    }

    function textField(
        id:
            | 'legal_basis'
            | 'earmark_responsibility_center'
            | 'fund_details'
            | 'pr_title',
        label: string,
        disabled = false,
    ) {
        return (
            <div className="space-y-2">
                <Label htmlFor={id}>{label}</Label>
                <Input
                    id={id}
                    value={form.data[id] ?? ''}
                    disabled={disabled}
                    onChange={(event) => form.setData(id, event.target.value)}
                    onBlur={() => form.validate(id)}
                />
                <InputError message={form.errors[id]} />
            </div>
        );
    }

    const errors = form.errors as Record<string, string | undefined>;

    return (
        <>
            <Head title={`Earmark ${purchaseRequest.pr_number}`} />
            <div className="flex flex-1 flex-col gap-6 p-4">
                <Heading
                    title={
                        isAmend
                            ? `Earmark ${purchaseRequest.earmark_id}`
                            : `Earmark review: ${purchaseRequest.pr_number}`
                    }
                    description={`${purchaseRequest.pr_title ?? ''} · ${purchaseRequest.department?.name ?? ''} · ${purchaseRequest.status_label}`}
                />

                <form
                    className="grid max-w-3xl gap-4"
                    onSubmit={(event) => {
                        event.preventDefault();

                        if (isAmend) {
                            form.patch(amendEarmark.url(purchaseRequest.id), {
                                preserveScroll: true,
                            });

                            return;
                        }

                        approve();
                    }}
                >
                    <div className="space-y-2">
                        <Label>Fund cluster</Label>
                        <Select
                            value={form.data.fund_cluster_code ?? undefined}
                            onValueChange={(value) =>
                                form.setData(
                                    'fund_cluster_code',
                                    value as FundClusterCode,
                                )
                            }
                        >
                            <SelectTrigger data-testid="fund-cluster-select">
                                <SelectValue placeholder="Select fund cluster" />
                            </SelectTrigger>
                            <SelectContent>
                                {options.fundClusters.map((cluster) => (
                                    <SelectItem
                                        key={cluster.value}
                                        value={cluster.value}
                                    >
                                        {cluster.label}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                        <InputError message={form.errors.fund_cluster_code} />
                    </div>
                    {textField(
                        'fund_details',
                        'Fund details (optional)',
                        !form.data.fund_cluster_code,
                    )}

                    {!isAmend && (
                        <div className="space-y-2">
                            <Label>Procurement type</Label>
                            <Select
                                value={form.data.procurement_type ?? undefined}
                                onValueChange={(value) =>
                                    form.setData(
                                        'procurement_type',
                                        value as ProcurementType,
                                    )
                                }
                            >
                                <SelectTrigger data-testid="procurement-type-select">
                                    <SelectValue placeholder="Select type" />
                                </SelectTrigger>
                                <SelectContent>
                                    {options.procurementTypes.map((type) => (
                                        <SelectItem
                                            key={type.value}
                                            value={type.value}
                                        >
                                            {type.label}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            <InputError
                                message={form.errors.procurement_type}
                            />
                        </div>
                    )}

                    <fieldset className="space-y-2">
                        <legend className="text-sm font-medium">
                            Object of expenditures
                        </legend>
                        {form.data.earmark_object_expenditures.map(
                            (row, rowIndex) => (
                                <div
                                    key={rowIndex}
                                    className="grid grid-cols-[1fr_2fr_1fr_auto] items-start gap-2"
                                >
                                    <Input
                                        aria-label={`Line ${rowIndex + 1} code`}
                                        placeholder="Code"
                                        value={row.code ?? ''}
                                        onChange={(event) =>
                                            setRow(
                                                rowIndex,
                                                'code',
                                                event.target.value,
                                            )
                                        }
                                    />
                                    <Input
                                        aria-label={`Line ${rowIndex + 1} description`}
                                        placeholder="Description"
                                        value={row.description ?? ''}
                                        onChange={(event) =>
                                            setRow(
                                                rowIndex,
                                                'description',
                                                event.target.value,
                                            )
                                        }
                                    />
                                    <Input
                                        aria-label={`Line ${rowIndex + 1} amount`}
                                        placeholder="0.00"
                                        inputMode="decimal"
                                        className="text-right tabular-nums"
                                        value={row.amount ?? ''}
                                        onChange={(event) =>
                                            setRow(
                                                rowIndex,
                                                'amount',
                                                event.target.value,
                                            )
                                        }
                                    />
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon"
                                        aria-label={`Remove line ${rowIndex + 1}`}
                                        disabled={
                                            form.data
                                                .earmark_object_expenditures
                                                .length === 1
                                        }
                                        onClick={() =>
                                            form.setData(
                                                'earmark_object_expenditures',
                                                form.data.earmark_object_expenditures.filter(
                                                    (_, index) =>
                                                        index !== rowIndex,
                                                ),
                                            )
                                        }
                                    >
                                        <Trash2 />
                                    </Button>
                                    {['code', 'description', 'amount'].map(
                                        (field) => (
                                            <InputError
                                                key={field}
                                                className="col-span-4"
                                                message={
                                                    errors[
                                                        `earmark_object_expenditures.${rowIndex}.${field}`
                                                    ]
                                                }
                                            />
                                        ),
                                    )}
                                </div>
                            ),
                        )}
                        <div className="flex items-center justify-between">
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() =>
                                    form.setData(
                                        'earmark_object_expenditures',
                                        [
                                            ...form.data
                                                .earmark_object_expenditures,
                                            emptyRow,
                                        ],
                                    )
                                }
                            >
                                <Plus /> Add line
                            </Button>
                            <span className="text-sm tabular-nums">
                                Line total: {peso.format(lineTotal / 100)}
                            </span>
                        </div>
                        <InputError
                            message={errors.earmark_object_expenditures}
                        />
                    </fieldset>

                    <div className="space-y-2">
                        <Label htmlFor="approved_budget_total">
                            Approved total
                        </Label>
                        <div className="flex gap-2">
                            <Input
                                id="approved_budget_total"
                                inputMode="decimal"
                                className="text-right tabular-nums"
                                value={form.data.approved_budget_total}
                                disabled={isAmend}
                                onChange={(event) =>
                                    form.setData(
                                        'approved_budget_total',
                                        event.target.value,
                                    )
                                }
                            />
                            {!isAmend && lineTotal > 0 && (
                                <Button
                                    type="button"
                                    variant="outline"
                                    onClick={() =>
                                        form.setData(
                                            'approved_budget_total',
                                            (lineTotal / 100).toFixed(2),
                                        )
                                    }
                                >
                                    Use line total
                                </Button>
                            )}
                        </div>
                        <InputError
                            message={form.errors.approved_budget_total}
                        />
                    </div>

                    <div className="space-y-2">
                        <Label htmlFor="earmark_date_to">Valid until</Label>
                        <Input
                            id="earmark_date_to"
                            type="date"
                            min={options.earmarkStartDate}
                            value={form.data.earmark_date_to ?? ''}
                            onChange={(event) =>
                                form.setData(
                                    'earmark_date_to',
                                    event.target.value,
                                )
                            }
                            onBlur={() => form.validate('earmark_date_to')}
                        />
                        <InputError message={form.errors.earmark_date_to} />
                    </div>
                    {textField('legal_basis', 'Legal basis')}
                    <div className="space-y-2">
                        <Label htmlFor="earmark_programs_activities">
                            Programs / projects / activities
                        </Label>
                        <Textarea
                            id="earmark_programs_activities"
                            value={form.data.earmark_programs_activities ?? ''}
                            onChange={(event) =>
                                form.setData(
                                    'earmark_programs_activities',
                                    event.target.value,
                                )
                            }
                            onBlur={() =>
                                form.validate('earmark_programs_activities')
                            }
                        />
                        <InputError
                            message={form.errors.earmark_programs_activities}
                        />
                    </div>
                    {textField(
                        'earmark_responsibility_center',
                        'Responsibility center',
                    )}
                    {!isAmend && textField('pr_title', 'Title on earmark')}

                    <div className="space-y-2">
                        <Label htmlFor="remarks">
                            Remarks for the CEO and the earmark
                        </Label>
                        <Textarea
                            id="remarks"
                            value={form.data.remarks ?? ''}
                            onChange={(event) =>
                                form.setData('remarks', event.target.value)
                            }
                        />
                        <InputError message={form.errors.remarks} />
                    </div>

                    {isAmend && (
                        <div className="space-y-2">
                            <Label htmlFor="amendment_reason">
                                Reason for amendment
                            </Label>
                            <Textarea
                                id="amendment_reason"
                                value={form.data.amendment_reason}
                                onChange={(event) =>
                                    form.setData(
                                        'amendment_reason',
                                        event.target.value,
                                    )
                                }
                            />
                            <InputError message={errors.amendment_reason} />
                        </div>
                    )}

                    <div className="flex flex-wrap gap-2">
                        {can.approve && (
                            <Button type="submit" disabled={form.processing}>
                                Approve earmark
                            </Button>
                        )}
                        {can.saveDraft && (
                            <Button
                                type="button"
                                variant="outline"
                                disabled={form.processing}
                                onClick={() =>
                                    router.patch(
                                        draft.url(purchaseRequest.id),
                                        form.data,
                                        { preserveScroll: true },
                                    )
                                }
                            >
                                Save draft
                            </Button>
                        )}
                        {isAmend && can.amend && (
                            <Button type="submit" disabled={form.processing}>
                                Save amendment
                            </Button>
                        )}
                        {can.export && (
                            <Button variant="outline" asChild>
                                <a href={exportEarmark.url(purchaseRequest.id)}>
                                    Export earmark
                                </a>
                            </Button>
                        )}
                    </div>
                </form>

                {can.defer && (
                    <form
                        className="grid max-w-3xl gap-2 border-t pt-4"
                        onSubmit={(event) => {
                            event.preventDefault();
                            deferForm.post(reject.url(purchaseRequest.id));
                        }}
                    >
                        <Label htmlFor="rejection_reason">
                            Reason for deferral (at least 10 characters)
                        </Label>
                        <Textarea
                            id="rejection_reason"
                            value={deferForm.data.rejection_reason}
                            onChange={(event) =>
                                deferForm.setData(
                                    'rejection_reason',
                                    event.target.value,
                                )
                            }
                        />
                        <InputError
                            message={deferForm.errors.rejection_reason}
                        />
                        <div>
                            <Button
                                type="submit"
                                variant="outline"
                                disabled={
                                    deferForm.processing ||
                                    deferForm.data.rejection_reason.trim()
                                        .length < 10
                                }
                            >
                                Defer request
                            </Button>
                        </div>
                    </form>
                )}
            </div>
        </>
    );
}

BudgetPurchaseRequestEdit.layout = {
    breadcrumbs: [{ title: 'Budget queue', href: index() }],
};
