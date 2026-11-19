import { z } from 'zod';

export const purchaseRequestItemSchema = z
    .object({
        is_lot: z.boolean().optional(),
        lot_name: z.string().max(255).optional().nullable(),
        parent_lot_index: z.number().int().min(0).optional().nullable(),
        ppmp_item_id: z.number().int().optional().nullable(),
        quantity_requested: z.number().int().min(1).optional().nullable(),
        item_name: z.string().optional().nullable(),
        estimated_unit_cost: z.number().min(0).optional().nullable(),
    })
    .superRefine((item, context) => {
        if (item.is_lot) {
            if (!item.lot_name || item.lot_name.trim() === '') {
                context.addIssue({
                    code: 'custom',
                    message: 'Lot name is required.',
                    path: ['lot_name'],
                });
            }

            return;
        }

        if (!item.ppmp_item_id) {
            context.addIssue({
                code: 'custom',
                message: 'Select a PPMP item.',
                path: ['ppmp_item_id'],
            });
        }

        if (!item.quantity_requested || item.quantity_requested < 1) {
            context.addIssue({
                code: 'custom',
                message: 'Quantity must be at least 1.',
                path: ['quantity_requested'],
            });
        }

        if (!item.item_name || item.item_name.trim() === '') {
            context.addIssue({
                code: 'custom',
                message: 'Item description is required.',
                path: ['item_name'],
            });
        }

        if (
            item.estimated_unit_cost === undefined ||
            item.estimated_unit_cost === null
        ) {
            context.addIssue({
                code: 'custom',
                message: 'Unit cost is required.',
                path: ['estimated_unit_cost'],
            });
        }
    });

export const purchaseRequestCreateSchema = z.object({
    pr_title: z.string().min(1, 'Title is required.').max(255),
    purpose: z.string().min(1, 'Purpose is required.'),
    justification: z.string().nullable().optional(),
    items: z.array(purchaseRequestItemSchema).min(1, 'Add at least one item.'),
});

/** Client mirror of ApproveEarmarkRequest's required-field rules (the server stays the source of truth). */
export const earmarkSchema = z.object({
    approved_budget_total: z
        .string()
        .trim()
        .min(1, 'The approved budget total is required.')
        .regex(
            /^\d+(\.\d{1,2})?$/,
            'Enter an amount with at most 2 decimal places.',
        ),
    legal_basis: z
        .string()
        .trim()
        .min(1, 'The legal basis is required.')
        .max(255),
    fund_cluster_code: z.enum(['01', '05', '06', '07'], {
        error: 'Select a fund cluster.',
    }),
    procurement_type: z.enum(
        [
            'supplies_materials',
            'equipment',
            'infrastructure',
            'services',
            'consulting_services',
        ],
        { error: 'Select a procurement type.' },
    ),
    earmark_programs_activities: z
        .string()
        .trim()
        .min(1, 'The programs, projects and activities are required.'),
    earmark_responsibility_center: z
        .string()
        .trim()
        .min(1, 'The responsibility center is required.'),
    earmark_date_to: z.string().min(1, 'The earmark end date is required.'),
    remarks: z
        .string()
        .trim()
        .min(1, 'Remarks are required to forward to CEO for approval.'),
});

export function zodIssuesToFormErrors(
    error: z.ZodError,
): Record<string, string> {
    const errors: Record<string, string> = {};

    for (const issue of error.issues) {
        const path = issue.path.join('.');

        if (path !== '' && errors[path] === undefined) {
            errors[path] = issue.message;
        }
    }

    return errors;
}
