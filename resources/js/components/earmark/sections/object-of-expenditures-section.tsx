import { Field, fieldAria } from '@/components/earmark/field';
import { OoeGrid } from '@/components/earmark/ooe-grid/ooe-grid';
import { useEarmarkWorkspace } from '@/components/earmark/workspace-context';
import InputError from '@/components/input-error';
import { Button } from '@/components/ui/button';
import { Money } from '@/components/ui-shared/money';
import { MoneyInput } from '@/components/ui-shared/money-input';
import { fromCentavos, toCentavos } from '@/lib/earmark/money';
import { hasAmounts, sumCentavos } from '@/lib/earmark/ooe';

/** ② The expenditure lines, with the approved total directly under the lines it must match. */
export function ObjectOfExpendituresSection() {
    const {
        mode,
        readOnly,
        data,
        setField,
        errors,
        touch,
        purchaseRequest,
        suggestions,
    } = useEarmarkWorkspace();
    const rows = data.earmark_object_expenditures;
    const lineTotal = sumCentavos(rows);
    const linesHaveAmounts = hasAmounts(rows);
    const canUseLineTotal =
        linesHaveAmounts &&
        toCentavos(data.approved_budget_total) !== lineTotal;

    return (
        <>
            <OoeGrid
                rows={rows}
                onRowsChange={(next) =>
                    setField('earmark_object_expenditures', next)
                }
                errors={errors}
                codeSuggestions={suggestions?.codes ?? []}
                estimatedTotal={purchaseRequest.estimated_total}
                disabled={readOnly}
                onCellBlur={touch}
            />
            <InputError message={errors.earmark_object_expenditures} />

            {mode === 'review' ? (
                <Field
                    id="approved_budget_total"
                    label="Approved total"
                    required
                    hint="Must equal the line total when lines have amounts."
                    error={errors.approved_budget_total}
                    className="max-w-md"
                >
                    <div className="flex gap-2">
                        <MoneyInput
                            id="approved_budget_total"
                            className="max-w-48"
                            disabled={readOnly}
                            value={data.approved_budget_total}
                            onValueChange={(value) =>
                                setField('approved_budget_total', value)
                            }
                            onBlur={() => touch('approved_budget_total')}
                            {...fieldAria(
                                'approved_budget_total',
                                errors.approved_budget_total,
                                true,
                            )}
                        />
                        {canUseLineTotal && !readOnly && (
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() =>
                                    setField(
                                        'approved_budget_total',
                                        fromCentavos(lineTotal),
                                    )
                                }
                            >
                                Use line total
                            </Button>
                        )}
                    </div>
                </Field>
            ) : (
                <div className="grid gap-1 text-sm">
                    <span className="font-medium">Approved total</span>
                    <Money
                        withSign
                        className="text-base font-semibold"
                        centavos={
                            linesHaveAmounts
                                ? lineTotal
                                : toCentavos(purchaseRequest.estimated_total)
                        }
                    />
                    <span className="text-muted-foreground text-xs">
                        Updates from the line total when lines change.
                    </span>
                </div>
            )}
        </>
    );
}
