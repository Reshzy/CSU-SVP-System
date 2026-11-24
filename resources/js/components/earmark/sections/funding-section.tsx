import { Field, fieldAria } from '@/components/earmark/field';
import { useEarmarkWorkspace } from '@/components/earmark/workspace-context';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { FreeTextCombobox } from '@/components/ui-shared/free-text-combobox';
import { formatFundingSource } from '@/lib/earmark/funding-source';
import type { FundClusterCode, ProcurementType } from '@/types/earmark';

function unique(values: string[]): string[] {
    return Array.from(new Set(values.filter((value) => value.trim() !== '')));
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
    } = useEarmarkWorkspace();
    const cluster = data.fund_cluster_code;
    const printsAs = formatFundingSource(cluster, data.fund_details);
    const detailOptions = cluster
        ? unique([
              ...(options.fundDetailPresets[cluster] ?? []),
              ...(suggestions?.fundDetails[cluster] ?? []),
          ]).map((value) => ({ value }))
        : [];
    const procurementLabel =
        options.procurementTypes.find(
            (type) => type.value === data.procurement_type,
        )?.label ?? 'Not set';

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

            {mode === 'review' ? (
                <fieldset className="grid gap-3">
                    <legend className="mb-2 text-sm font-medium">
                        Procurement type
                        <span className="text-destructive" aria-hidden>
                            *
                        </span>
                        <span className="sr-only">(required)</span>
                    </legend>
                    <RadioGroup
                        value={data.procurement_type ?? ''}
                        disabled={readOnly}
                        onValueChange={(value) => {
                            setField(
                                'procurement_type',
                                value as ProcurementType,
                            );
                            touch('procurement_type');
                        }}
                        className="grid gap-2 sm:grid-cols-2 @6xl:grid-cols-3"
                        aria-invalid={Boolean(errors.procurement_type)}
                        aria-describedby={
                            errors.procurement_type
                                ? 'procurement_type-error'
                                : undefined
                        }
                    >
                        {options.procurementTypes.map((type, index) => (
                            <Label
                                key={type.value}
                                htmlFor={
                                    index === 0
                                        ? 'procurement_type'
                                        : `procurement_type-${type.value}`
                                }
                                className="hover:bg-foreground/[0.03] has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-primary/5 flex cursor-pointer items-center gap-2.5 rounded-md border px-3 py-2.5 font-normal"
                            >
                                <RadioGroupItem
                                    id={
                                        index === 0
                                            ? 'procurement_type'
                                            : `procurement_type-${type.value}`
                                    }
                                    value={type.value}
                                />
                                {type.label}
                            </Label>
                        ))}
                    </RadioGroup>
                    {errors.procurement_type && (
                        <p
                            id="procurement_type-error"
                            className="text-sm text-red-600 dark:text-red-400"
                        >
                            {errors.procurement_type}
                        </p>
                    )}
                </fieldset>
            ) : (
                <div className="grid gap-1 text-sm">
                    <span className="font-medium">Procurement type</span>
                    <span className="text-muted-foreground">
                        {procurementLabel}
                    </span>
                </div>
            )}
        </>
    );
}
