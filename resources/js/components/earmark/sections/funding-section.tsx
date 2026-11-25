import { Field, fieldAria } from '@/components/earmark/field';
import { useEarmarkWorkspace } from '@/components/earmark/workspace-context';
import { Button } from '@/components/ui/button';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { FreeTextCombobox } from '@/components/ui-shared/free-text-combobox';
import { formatFundingSource } from '@/lib/earmark/funding-source';
import {
    formatPurchaseRequestLine,
    normalizeProcurementType,
} from '@/lib/earmark/procurement-type';
import { PROCUREMENT_TYPE_MAX_LENGTH } from '@/lib/earmark/schema';
import type { FundClusterCode } from '@/types/earmark';

function unique(values: string[]): string[] {
    return Array.from(new Set(values.filter((value) => value.trim() !== '')));
}

/** First spelling wins, so presets keep their casing over earlier typed values. */
function uniqueIgnoringCase(values: string[]): string[] {
    const seen = new Map<string, string>();

    for (const value of values) {
        const normalized = normalizeProcurementType(value);
        const key = normalized.toLowerCase();

        if (normalized !== '' && !seen.has(key)) {
            seen.set(key, normalized);
        }
    }

    return Array.from(seen.values());
}

function sameType(a: string, b: string | null): boolean {
    return (
        normalizeProcurementType(a).toLowerCase() ===
        normalizeProcurementType(b).toLowerCase()
    );
}

/** ① Fund cluster, fund details (with the printed fund line) and procurement type. */
export function FundingSection() {
    const {
        mode,
        readOnly,
        data,
        setField,
        errors,
        touch,
        options,
        suggestions,
        purchaseRequest,
    } = useEarmarkWorkspace();
    const cluster = data.fund_cluster_code;
    const printsAs = formatFundingSource(cluster, data.fund_details);
    const detailOptions = cluster
        ? unique([
              ...(options.fundDetailPresets[cluster] ?? []),
              ...(suggestions?.fundDetails[cluster] ?? []),
          ]).map((value) => ({ value }))
        : [];
    const isEditable = mode === 'review' && !readOnly;
    const procurementOptions = uniqueIgnoringCase([
        ...options.procurementTypes,
        ...(suggestions?.procurementTypes ?? []),
    ]).map((value) => ({ value }));
    const printedType = normalizeProcurementType(
        data.procurement_type,
    ).toUpperCase();
    const purchaseRequestLine = formatPurchaseRequestLine(
        null,
        purchaseRequest.pr_number,
        purchaseRequest.created_at,
    );

    return (
        <>
            <div className="grid gap-5 md:grid-cols-2">
                <Field
                    id="fund_cluster_code"
                    label="Fund cluster"
                    required
                    error={errors.fund_cluster_code}
                >
                    <Select
                        value={cluster ?? undefined}
                        disabled={readOnly}
                        onValueChange={(value) => {
                            setField(
                                'fund_cluster_code',
                                value as FundClusterCode,
                            );
                            touch('fund_cluster_code');
                        }}
                    >
                        <SelectTrigger
                            id="fund_cluster_code"
                            data-testid="fund-cluster-select"
                            className="w-full"
                            {...fieldAria(
                                'fund_cluster_code',
                                errors.fund_cluster_code,
                            )}
                        >
                            <SelectValue placeholder="Select fund cluster" />
                        </SelectTrigger>
                        <SelectContent>
                            {options.fundClusters.map((option) => (
                                <SelectItem
                                    key={option.value}
                                    value={option.value}
                                >
                                    {option.label}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </Field>

                <Field
                    id="fund_details"
                    label="Fund details"
                    hint={
                        cluster
                            ? 'Optional. Pick a preset or type your own.'
                            : 'Choose a fund cluster first.'
                    }
                    error={errors.fund_details}
                >
                    <FreeTextCombobox
                        id="fund_details"
                        placeholder="e.g. General Fund"
                        disabled={readOnly || !cluster}
                        value={data.fund_details}
                        options={detailOptions}
                        groupHeading="Presets and earlier values"
                        onValueChange={(value) =>
                            setField('fund_details', value)
                        }
                        onBlur={() => touch('fund_details')}
                        {...fieldAria(
                            'fund_details',
                            errors.fund_details,
                            true,
                        )}
                    />
                </Field>
            </div>

            <p
                className="bg-muted/50 rounded-md border px-3 py-2 text-sm"
                aria-live="polite"
            >
                <span className="text-muted-foreground">
                    Printed as the fund:{' '}
                </span>
                <span className="font-medium">{printsAs ?? '—'}</span>
            </p>

            <Field
                id="procurement_type"
                label="Procurement type"
                required={isEditable}
                hint={
                    isEditable
                        ? 'Pick a common type or type your own, e.g. Feeds or Garden tools.'
                        : mode === 'amend'
                          ? 'Set at approval; it cannot be amended.'
                          : undefined
                }
                error={errors.procurement_type}
            >
                {isEditable ? (
                    <div className="grid gap-2.5">
                        <FreeTextCombobox
                            id="procurement_type"
                            placeholder="e.g. Supplies and Materials"
                            className="md:max-w-md"
                            maxLength={PROCUREMENT_TYPE_MAX_LENGTH}
                            value={data.procurement_type}
                            options={procurementOptions}
                            groupHeading="Common and earlier types"
                            onValueChange={(value) =>
                                setField('procurement_type', value)
                            }
                            onBlur={() => touch('procurement_type')}
                            {...fieldAria(
                                'procurement_type',
                                errors.procurement_type,
                                true,
                            )}
                        />
                        <div
                            role="group"
                            aria-label="Common procurement types"
                            className="flex flex-wrap gap-1.5"
                        >
                            {options.procurementTypes.map((preset) => (
                                <Button
                                    key={preset}
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    className="aria-pressed:border-primary aria-pressed:bg-primary/10 aria-pressed:text-primary h-7 rounded-full px-3 text-xs font-normal"
                                    aria-pressed={sameType(
                                        preset,
                                        data.procurement_type,
                                    )}
                                    onClick={() => {
                                        setField('procurement_type', preset);
                                        touch('procurement_type');
                                    }}
                                >
                                    {preset}
                                </Button>
                            ))}
                        </div>
                    </div>
                ) : (
                    <p id="procurement_type" className="text-sm">
                        {normalizeProcurementType(data.procurement_type) ||
                            'Not set'}
                    </p>
                )}
            </Field>

            <p
                className="bg-muted/50 rounded-md border px-3 py-2 text-sm break-words"
                aria-live="polite"
                data-testid="procurement-line-preview"
            >
                <span className="text-muted-foreground">
                    Printed under Remarks:{' '}
                </span>
                {printedType === '' ? (
                    <span className="text-muted-foreground italic">
                        (procurement type){' '}
                    </span>
                ) : (
                    <span className="font-semibold">{printedType} </span>
                )}
                <span className="font-medium">{purchaseRequestLine}</span>
            </p>
        </>
    );
}
