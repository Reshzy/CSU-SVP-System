import { CharacterCount, Field, fieldAria } from '@/components/earmark/field';
import { useEarmarkWorkspace } from '@/components/earmark/workspace-context';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { FreeTextCombobox } from '@/components/ui-shared/free-text-combobox';
import { formatDisplayDate, toDateInput } from '@/lib/earmark/dates';

const DEFAULT_LEGAL_BASIS = 'Section 86 of RA 9184';

function unique(values: (string | null | undefined)[]): { value: string }[] {
    return Array.from(
        new Set(
            values.filter((value): value is string => Boolean(value?.trim())),
        ),
    ).map((value) => ({ value }));
}

/** Quick picks for "Valid until", measured from the earmark start date. */
function quickPicks(start: string): { label: string; value: string }[] {
    const date = new Date(`${start}T00:00:00`);
    const year = date.getFullYear();
    const month = date.getMonth();
    const quarterEndMonth = Math.floor(month / 3) * 3 + 2;

    return [
        {
            label: 'End of month',
            value: toDateInput(new Date(year, month + 1, 0)),
        },
        {
            label: 'End of quarter',
            value: toDateInput(new Date(year, quarterEndMonth + 1, 0)),
        },
        { label: 'End of fiscal year', value: `${year}-12-31` },
    ];
}

/** ③ Header text of the document: validity, legal basis, programs, responsibility center, title. */
export function EarmarkDetailsSection() {
    const {
        mode,
        readOnly,
        data,
        setField,
        errors,
        touch,
        purchaseRequest,
        options,
        suggestions,
    } = useEarmarkWorkspace();
    const start = options.earmarkStartDate;

    return (
        <>
            <Field
                id="earmark_date_to"
                label="Valid until"
                required
                hint={`The earmark starts ${formatDisplayDate(start)}${mode === 'review' ? ' (the approval date)' : ''}.`}
                error={errors.earmark_date_to}
            >
                <div className="flex flex-wrap items-center gap-2">
                    <Input
                        id="earmark_date_to"
                        type="date"
                        className="w-44"
                        min={start}
                        disabled={readOnly}
                        value={data.earmark_date_to ?? ''}
                        onChange={(event) =>
                            setField(
                                'earmark_date_to',
                                event.target.value || null,
                            )
                        }
                        onBlur={() => touch('earmark_date_to')}
                        {...fieldAria(
                            'earmark_date_to',
                            errors.earmark_date_to,
                            true,
                        )}
                    />
                    {!readOnly &&
                        quickPicks(start).map((pick) => (
                            <Button
                                key={pick.label}
                                type="button"
                                variant="ghost"
                                size="sm"
                                aria-pressed={
                                    data.earmark_date_to === pick.value
                                }
                                onClick={() => {
                                    setField('earmark_date_to', pick.value);
                                    touch('earmark_date_to');
                                }}
                            >
                                {pick.label}
                            </Button>
                        ))}
                </div>
            </Field>

            <div className="grid gap-5 md:grid-cols-2">
                <Field
                    id="legal_basis"
                    label="Legal basis"
                    required
                    error={errors.legal_basis}
                >
                    <FreeTextCombobox
                        id="legal_basis"
                        disabled={readOnly}
                        value={data.legal_basis}
                        options={unique([
                            DEFAULT_LEGAL_BASIS,
                            ...(suggestions?.legalBases ?? []),
                        ])}
                        groupHeading="Used on earlier earmarks"
                        onValueChange={(value) =>
                            setField('legal_basis', value)
                        }
                        onBlur={() => touch('legal_basis')}
                        {...fieldAria('legal_basis', errors.legal_basis)}
                    />
                </Field>

                <Field
                    id="earmark_responsibility_center"
                    label="Responsibility center"
                    required
                    error={errors.earmark_responsibility_center}
                >
                    <FreeTextCombobox
                        id="earmark_responsibility_center"
                        disabled={readOnly}
                        value={data.earmark_responsibility_center}
                        options={unique([
                            purchaseRequest.department?.name,
                            ...(suggestions?.responsibilityCenters ?? []),
                        ])}
                        groupHeading="Department and earlier values"
                        onValueChange={(value) =>
                            setField('earmark_responsibility_center', value)
                        }
                        onBlur={() => touch('earmark_responsibility_center')}
                        {...fieldAria(
                            'earmark_responsibility_center',
                            errors.earmark_responsibility_center,
                        )}
                    />
                </Field>
            </div>

            <Field
                id="earmark_programs_activities"
                label="Programs / projects / activities"
                required
                error={errors.earmark_programs_activities}
                action={
                    <CharacterCount
                        value={data.earmark_programs_activities}
                        max={1000}
                    />
                }
            >
                <Textarea
                    id="earmark_programs_activities"
                    className="min-h-16"
                    disabled={readOnly}
                    value={data.earmark_programs_activities ?? ''}
                    onChange={(event) =>
                        setField(
                            'earmark_programs_activities',
                            event.target.value,
                        )
                    }
                    onBlur={() => touch('earmark_programs_activities')}
                    {...fieldAria(
                        'earmark_programs_activities',
                        errors.earmark_programs_activities,
                    )}
                />
            </Field>

            {mode === 'review' ? (
                <Field
                    id="pr_title"
                    label="Title on earmark"
                    hint={`Optional. Appears before the PR number on the earmark, e.g. “Vehicle Acquisition, PR. NO. …”.`}
                    error={errors.pr_title}
                >
                    <Input
                        id="pr_title"
                        disabled={readOnly}
                        value={data.pr_title ?? ''}
                        onChange={(event) =>
                            setField('pr_title', event.target.value)
                        }
                        onBlur={() => touch('pr_title')}
                        {...fieldAria('pr_title', errors.pr_title, true)}
                    />
                </Field>
            ) : (
                <div className="grid gap-1 text-sm">
                    <span className="font-medium">Title on earmark</span>
                    <span className="text-muted-foreground">
                        {data.pr_title || 'None'}
                    </span>
                </div>
            )}
        </>
    );
}
