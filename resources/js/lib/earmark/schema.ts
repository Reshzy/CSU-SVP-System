import { z } from 'zod';
import { formatPeso, isValidAmount, toCentavos } from '@/lib/earmark/money';
import { hasAmounts, sumCentavos } from '@/lib/earmark/ooe';
import type { OoeRow } from '@/lib/earmark/ooe';
import { zodIssuesToFormErrors } from '@/lib/schemas';
import type { EarmarkFormData } from '@/types/earmark';

/** The workspace's form state: wire fields, keyed grid rows and the amend-only reason. */
export type WorkspaceFormData = Omit<
    EarmarkFormData,
    'earmark_object_expenditures'
> & {
    earmark_object_expenditures: OoeRow[];
    amendment_reason: string;
};

export type EarmarkMode = 'review' | 'amend';

const FUND_CLUSTERS = ['01', '05', '06', '07'] as const;

const PROCUREMENT_TYPES = [
    'supplies_materials',
    'equipment',
    'infrastructure',
    'services',
    'consulting_services',
] as const;

function text(
    required: string | null,
    max: number,
    maxMessage: string,
    min?: { length: number; message: string },
) {
    return z
        .string()
        .nullable()
        .transform((value) => (value ?? '').trim())
        .superRefine((value, context) => {
            if (value === '') {
                if (required !== null) {
                    context.addIssue({ code: 'custom', message: required });
                }

                return;
            }

            if (min && value.length < min.length) {
                context.addIssue({ code: 'custom', message: min.message });
            }

            if (value.length > max) {
                context.addIssue({ code: 'custom', message: maxMessage });
            }
        });
}

const lineSchema = z.object({
    code: text(null, 50, 'Code may not be longer than 50 characters.'),
    description: text(
        null,
        255,
        'Description may not be longer than 255 characters.',
    ),
    amount: z
        .string()
        .nullable()
        .superRefine((value, context) => {
            const trimmed = (value ?? '').trim();

            if (trimmed === '') {
                return;
            }

            if (!isValidAmount(trimmed)) {
                context.addIssue({
                    code: 'custom',
                    message: /^\d[\d,]*\.\d{3,}$/.test(trimmed)
                        ? 'Amount can have at most 2 decimal places.'
                        : 'Amount must be a number of 0 or more.',
                });
            }
        }),
});

/**
 * Client mirror of ApproveEarmarkRequest (review) and AmendEarmarkRequest (amend).
 * The Form Request stays the source of truth; this only gives instant feedback.
 */
export function earmarkSchema(mode: EarmarkMode, earmarkStartDate: string) {
    const isReview = mode === 'review';

    return z
        .object({
            approved_budget_total: isReview
                ? z.string().superRefine((value, context) => {
                      const trimmed = value.trim();

                      if (trimmed === '') {
                          context.addIssue({
                              code: 'custom',
                              message: 'The approved budget total is required.',
                          });
                      } else if (!isValidAmount(trimmed)) {
                          context.addIssue({
                              code: 'custom',
                              message:
                                  'Enter an amount with at most 2 decimal places.',
                          });
                      } else if (toCentavos(trimmed) <= 0) {
                          context.addIssue({
                              code: 'custom',
                              message:
                                  'The approved budget total must be greater than zero.',
                          });
                      }
                  })
                : z.string(),
            fund_cluster_code: z.enum(FUND_CLUSTERS, {
                error: 'Select a fund cluster.',
            }),
            fund_details: text(
                null,
                255,
                'Fund details may not be longer than 255 characters.',
            ),
            procurement_type: isReview
                ? z.enum(PROCUREMENT_TYPES, {
                      error: 'Select a procurement type.',
                  })
                : z.string().nullable(),
            pr_title: text(
                null,
                255,
                'The title may not be longer than 255 characters.',
            ),
            legal_basis: text(
                'The legal basis is required.',
                255,
                'The legal basis may not be longer than 255 characters.',
            ),
            earmark_programs_activities: text(
                'The programs, projects and activities are required.',
                1000,
                'Keep this under 1,000 characters.',
            ),
            earmark_responsibility_center: text(
                'The responsibility center is required.',
                255,
                'The responsibility center may not be longer than 255 characters.',
            ),
            earmark_date_to: z
                .string()
                .nullable()
                .superRefine((value, context) => {
                    if (!value) {
                        context.addIssue({
                            code: 'custom',
                            message: 'The earmark end date is required.',
                        });
                    } else if (value < earmarkStartDate) {
                        context.addIssue({
                            code: 'custom',
                            message:
                                'The earmark end date must be on or after the earmark date.',
                        });
                    }
                }),
            earmark_object_expenditures: z.array(lineSchema),
            remarks: text(
                isReview
                    ? 'Remarks are required to forward to CEO for approval.'
                    : null,
                2000,
                'Remarks may not be longer than 2,000 characters.',
            ),
            amendment_reason: isReview
                ? z.string()
                : text(
                      'Give a reason for this amendment.',
                      1000,
                      'Keep the reason under 1,000 characters.',
                      {
                          length: 5,
                          message:
                              'The reason for amendment must be at least 5 characters.',
                      },
                  ),
        })
        .superRefine((data, context) => {
            const rows = data.earmark_object_expenditures;

            if (
                !isReview ||
                !hasAmounts(rows) ||
                !isValidAmount(data.approved_budget_total) ||
                rows.some(
                    (row) =>
                        (row.amount ?? '').trim() !== '' &&
                        !isValidAmount(row.amount),
                )
            ) {
                return;
            }

            const lineTotal = sumCentavos(rows);

            if (toCentavos(data.approved_budget_total) !== lineTotal) {
                context.addIssue({
                    code: 'custom',
                    path: ['approved_budget_total'],
                    message: `The approved total must equal the object of expenditures total (${formatPeso(lineTotal)}).`,
                });
            }
        });
}

/** Field key → first message, e.g. `earmark_object_expenditures.1.amount`. */
export function validateEarmark(
    data: WorkspaceFormData,
    mode: EarmarkMode,
    earmarkStartDate: string,
): Record<string, string> {
    const parsed = earmarkSchema(mode, earmarkStartDate).safeParse(data);

    return parsed.success ? {} : zodIssuesToFormErrors(parsed.error);
}
