import { useState } from 'react';
import { CharacterCount, Field, fieldAria } from '@/components/earmark/field';
import { useEarmarkWorkspace } from '@/components/earmark/workspace-context';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';

/** ④ Remarks for the CEO and the document; in amend mode also the (unprinted) reason. */
export function DecisionSection() {
    const { mode, readOnly, data, setField, errors, touch, purchaseRequest } =
        useEarmarkWorkspace();
    const [replacedRemarks, setReplacedRemarks] = useState<string | null>(null);
    const purpose = (purchaseRequest.purpose ?? '').trim();
    const isReview = mode === 'review';

    function replaceWithPurpose(): void {
        const current = data.remarks ?? '';

        setReplacedRemarks(current.trim() === '' ? null : current);
        setField('remarks', purpose);
        touch('remarks');
    }

    return (
        <>
            <Field
                id="remarks"
                label="Remarks for the CEO and the earmark"
                required={isReview}
                hint="Shown to the CEO and printed on the earmark."
                error={errors.remarks}
                action={
                    !readOnly &&
                    purpose !== '' &&
                    data.remarks !== purpose && (
                        <Button
                            type="button"
                            variant="link"
                            size="sm"
                            onClick={replaceWithPurpose}
                        >
                            Use PR purpose
                        </Button>
                    )
                }
            >
                <Textarea
                    id="remarks"
                    className="min-h-24"
                    disabled={readOnly}
                    value={data.remarks ?? ''}
                    onChange={(event) => {
                        setReplacedRemarks(null);
                        setField('remarks', event.target.value);
                    }}
                    onBlur={() => touch('remarks')}
                    {...fieldAria('remarks', errors.remarks, true)}
                />
                <div className="flex items-center justify-between gap-2">
                    <p
                        className="text-muted-foreground text-xs"
                        aria-live="polite"
                    >
                        {replacedRemarks !== null && (
                            <>
                                Replaced your remarks with the PR purpose.{' '}
                                <Button
                                    type="button"
                                    variant="link"
                                    size="sm"
                                    className="text-xs"
                                    onClick={() => {
                                        setField('remarks', replacedRemarks);
                                        setReplacedRemarks(null);
                                    }}
                                >
                                    Undo
                                </Button>
                            </>
                        )}
                    </p>
                    <CharacterCount value={data.remarks} max={2000} />
                </div>
            </Field>

            {!isReview && (
                <Field
                    id="amendment_reason"
                    label="Reason for amendment"
                    required
                    hint="Kept in the earmark history. Not printed."
                    error={errors.amendment_reason}
                    action={
                        <CharacterCount
                            value={data.amendment_reason}
                            max={1000}
                        />
                    }
                >
                    <Textarea
                        id="amendment_reason"
                        className="min-h-16"
                        disabled={readOnly}
                        value={data.amendment_reason}
                        onChange={(event) =>
                            setField('amendment_reason', event.target.value)
                        }
                        onBlur={() => touch('amendment_reason')}
                        {...fieldAria(
                            'amendment_reason',
                            errors.amendment_reason,
                            true,
                        )}
                    />
                </Field>
            )}
        </>
    );
}
