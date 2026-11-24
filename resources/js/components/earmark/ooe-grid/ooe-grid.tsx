import {
    ArrowDown,
    ArrowUp,
    Copy,
    MoreHorizontal,
    Plus,
    Trash2,
    TriangleAlert,
} from 'lucide-react';
import { useEffect, useRef } from 'react';
import type { KeyboardEvent } from 'react';
import { OoeCodeCombobox } from '@/components/earmark/ooe-grid/ooe-code-combobox';
import InputError from '@/components/input-error';
import { Button } from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Money } from '@/components/ui-shared/money';
import { MoneyInput } from '@/components/ui-shared/money-input';
import { toCentavos } from '@/lib/earmark/money';
import {
    isRowEmpty,
    isUnlabeled,
    moveRow,
    newRow,
    sumCentavos,
} from '@/lib/earmark/ooe';
import type { OoeRow } from '@/lib/earmark/ooe';
import { cn } from '@/lib/utils';
import type { CodeSuggestion, Money as MoneyValue } from '@/types/earmark';

type Field = 'code' | 'description' | 'amount';

type OoeGridProps = {
    rows: OoeRow[];
    onRowsChange: (rows: OoeRow[]) => void;
    /** Visible errors keyed like `earmark_object_expenditures.1.amount`. */
    errors: Record<string, string | undefined>;
    codeSuggestions: CodeSuggestion[];
    estimatedTotal: MoneyValue;
    disabled?: boolean;
    onCellBlur?: (errorKey: string) => void;
};

function errorKey(index: number, field: Field): string {
    return `earmark_object_expenditures.${index}.${field}`;
}

/**
 * Editable Object of Expenditures table. Keyboard: Enter on the last amount adds a line,
 * Ctrl+Backspace removes an empty line, Alt+↑/↓ moves a line. Below 768 px each line
 * becomes a labelled card.
 */
export function OoeGrid({
    rows,
    onRowsChange,
    errors,
    codeSuggestions,
    estimatedTotal,
    disabled = false,
    onCellBlur,
}: OoeGridProps) {
    const cells = useRef(new Map<string, HTMLInputElement>());
    const pendingFocus = useRef<string | null>(null);
    const total = sumCentavos(rows);

    useEffect(() => {
        if (pendingFocus.current === null) {
            return;
        }

        cells.current.get(pendingFocus.current)?.focus();
        pendingFocus.current = null;
    });

    function cellRef(row: OoeRow, field: Field) {
        return (element: HTMLInputElement | null) => {
            const key = `${row.key}:${field}`;

            if (element) {
                cells.current.set(key, element);
            } else {
                cells.current.delete(key);
            }
        };
    }

    function update(index: number, values: Partial<OoeRow>): void {
        onRowsChange(
            rows.map((row, rowIndex) =>
                rowIndex === index ? { ...row, ...values } : row,
            ),
        );
    }

    function addRow(after = rows.length - 1): void {
        const row = newRow();
        const next = [...rows];

        next.splice(after + 1, 0, row);
        pendingFocus.current = `${row.key}:code`;
        onRowsChange(next);
    }

    function removeRow(index: number): void {
        if (rows.length === 1) {
            onRowsChange([newRow()]);

            return;
        }

        const neighbour = rows[index - 1] ?? rows[index + 1];

        pendingFocus.current = neighbour
            ? `${neighbour.key}:${index > 0 ? 'amount' : 'code'}`
            : null;
        onRowsChange(rows.filter((_, rowIndex) => rowIndex !== index));
    }

    function duplicateRow(index: number): void {
        const { code, description, amount } = rows[index];
        const copy = newRow({ code, description, amount });
        const next = [...rows];

        next.splice(index + 1, 0, copy);
        pendingFocus.current = `${copy.key}:code`;
        onRowsChange(next);
    }

    function shiftRow(index: number, offset: -1 | 1, field?: Field): void {
        const target = index + offset;

        if (target < 0 || target >= rows.length) {
            return;
        }

        if (field) {
            pendingFocus.current = `${rows[index].key}:${field}`;
        }

        onRowsChange(moveRow(rows, index, target));
    }

    function handleKeyDown(
        event: KeyboardEvent<HTMLInputElement>,
        index: number,
        field: Field,
    ): void {
        if (event.altKey && ['ArrowUp', 'ArrowDown'].includes(event.key)) {
            event.preventDefault();
            shiftRow(index, event.key === 'ArrowUp' ? -1 : 1, field);

            return;
        }

        if (
            (event.ctrlKey || event.metaKey) &&
            event.key === 'Backspace' &&
            isRowEmpty(rows[index]) &&
            rows.length > 1
        ) {
            event.preventDefault();
            removeRow(index);

            return;
        }

        if (
            event.key === 'Enter' &&
            field === 'amount' &&
            index === rows.length - 1 &&
            !event.ctrlKey &&
            !event.metaKey
        ) {
            event.preventDefault();
            addRow();
        }
    }

    const showPrefill =
        !disabled &&
        rows.length === 1 &&
        isRowEmpty(rows[0]) &&
        toCentavos(estimatedTotal) > 0;

    return (
        <div className="grid gap-3">
            <div
                role="group"
                aria-label="Object of expenditures lines"
                className="grid gap-3 md:gap-0 md:rounded-md md:border"
            >
                <div
                    aria-hidden
                    className="text-muted-foreground bg-muted/40 hidden grid-cols-[180px_minmax(0,1fr)_150px_2.25rem] gap-2 border-b px-2 py-2 text-xs font-medium md:grid"
                >
                    <span>Code</span>
                    <span>Description</span>
                    <span className="text-right">Amount</span>
                    <span />
                </div>

                {rows.map((row, index) => {
                    const line = index + 1;
                    const ids = {
                        code: `ooe-${index}-code`,
                        description: `ooe-${index}-description`,
                        amount: `ooe-${index}-amount`,
                    };
                    const rowErrors = (
                        ['code', 'description', 'amount'] as const
                    )
                        .map((field) => ({
                            field,
                            message: errors[errorKey(index, field)],
                        }))
                        .filter((error) => error.message);

                    return (
                        <div
                            key={row.key}
                            role="group"
                            aria-label={`Line ${line}`}
                            className="bg-card grid grid-cols-[minmax(0,1fr)_2.25rem] gap-x-2 gap-y-2 rounded-md border p-3 md:grid-cols-[180px_minmax(0,1fr)_150px_2.25rem] md:items-start md:rounded-none md:border-0 md:border-b md:bg-transparent md:p-2 md:last:border-b-0"
                        >
                            <p className="text-muted-foreground col-span-2 text-xs font-medium md:hidden">
                                Line {line}
                            </p>
                            <div className="col-start-1 grid gap-1">
                                <Label
                                    htmlFor={ids.code}
                                    className="md:sr-only"
                                >
                                    Code
                                </Label>
                                <OoeCodeCombobox
                                    id={ids.code}
                                    inputRef={cellRef(row, 'code')}
                                    aria-label={`Line ${line} code`}
                                    aria-invalid={Boolean(
                                        errors[errorKey(index, 'code')],
                                    )}
                                    aria-describedby={`ooe-${index}-errors`}
                                    placeholder="(5020301000)"
                                    disabled={disabled}
                                    value={row.code}
                                    suggestions={codeSuggestions}
                                    onValueChange={(code) =>
                                        update(index, { code })
                                    }
                                    onSuggestionPick={(code, description) =>
                                        update(index, {
                                            code,
                                            description:
                                                (
                                                    row.description ?? ''
                                                ).trim() === ''
                                                    ? description
                                                    : row.description,
                                        })
                                    }
                                    onKeyDown={(event) =>
                                        handleKeyDown(event, index, 'code')
                                    }
                                    onBlur={() =>
                                        onCellBlur?.(errorKey(index, 'code'))
                                    }
                                />
                            </div>
                            <div className="col-start-1 grid gap-1 md:col-start-2">
                                <Label
                                    htmlFor={ids.description}
                                    className="md:sr-only"
                                >
                                    Description
                                </Label>
                                <Input
                                    id={ids.description}
                                    ref={cellRef(row, 'description')}
                                    aria-label={`Line ${line} description`}
                                    aria-invalid={Boolean(
                                        errors[errorKey(index, 'description')],
                                    )}
                                    aria-describedby={`ooe-${index}-errors`}
                                    placeholder="Office Supplies Expense"
                                    disabled={disabled}
                                    value={row.description ?? ''}
                                    onChange={(event) =>
                                        update(index, {
                                            description: event.target.value,
                                        })
                                    }
                                    onKeyDown={(event) =>
                                        handleKeyDown(
                                            event,
                                            index,
                                            'description',
                                        )
                                    }
                                    onBlur={() =>
                                        onCellBlur?.(
                                            errorKey(index, 'description'),
                                        )
                                    }
                                />
                            </div>
                            <div className="col-start-1 grid gap-1 md:col-start-3">
                                <Label
                                    htmlFor={ids.amount}
                                    className="md:sr-only"
                                >
                                    Amount
                                </Label>
                                <MoneyInput
                                    id={ids.amount}
                                    ref={cellRef(row, 'amount')}
                                    aria-label={`Line ${line} amount`}
                                    aria-invalid={Boolean(
                                        errors[errorKey(index, 'amount')],
                                    )}
                                    aria-describedby={`ooe-${index}-errors`}
                                    placeholder="0.00"
                                    disabled={disabled}
                                    value={row.amount}
                                    onValueChange={(amount) =>
                                        update(index, { amount })
                                    }
                                    onKeyDown={(event) =>
                                        handleKeyDown(event, index, 'amount')
                                    }
                                    onBlur={() =>
                                        onCellBlur?.(errorKey(index, 'amount'))
                                    }
                                />
                            </div>
                            <div className="col-start-2 row-start-1 flex justify-end md:col-start-4 md:row-start-auto">
                                <DropdownMenu>
                                    <DropdownMenuTrigger asChild>
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="icon"
                                            disabled={disabled}
                                            aria-label={`Line ${line} actions`}
                                        >
                                            <MoreHorizontal />
                                        </Button>
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent align="end">
                                        <DropdownMenuItem
                                            onSelect={() => duplicateRow(index)}
                                        >
                                            <Copy /> Duplicate
                                        </DropdownMenuItem>
                                        <DropdownMenuItem
                                            disabled={index === 0}
                                            onSelect={() => shiftRow(index, -1)}
                                        >
                                            <ArrowUp /> Move up
                                            <span className="text-muted-foreground ml-auto text-xs">
                                                Alt+↑
                                            </span>
                                        </DropdownMenuItem>
                                        <DropdownMenuItem
                                            disabled={index === rows.length - 1}
                                            onSelect={() => shiftRow(index, 1)}
                                        >
                                            <ArrowDown /> Move down
                                            <span className="text-muted-foreground ml-auto text-xs">
                                                Alt+↓
                                            </span>
                                        </DropdownMenuItem>
                                        <DropdownMenuSeparator />
                                        <DropdownMenuItem
                                            variant="destructive"
                                            onSelect={() => removeRow(index)}
                                        >
                                            <Trash2 /> Remove line
                                        </DropdownMenuItem>
                                    </DropdownMenuContent>
                                </DropdownMenu>
                            </div>
                            <div
                                id={`ooe-${index}-errors`}
                                className="col-span-2 grid gap-1 empty:hidden md:col-span-4"
                            >
                                {rowErrors.map((error) => (
                                    <InputError
                                        key={error.field}
                                        // Server messages already start with "Line N:"; keep one prefix.
                                        message={`Line ${line} ${error.field}: ${(error.message ?? '').replace(/^Line \d+:\s*/, '')}`}
                                    />
                                ))}
                                {isUnlabeled(row) && (
                                    <p className="flex items-center gap-1.5 text-xs text-amber-700 dark:text-amber-400">
                                        <TriangleAlert
                                            className="size-3.5 shrink-0"
                                            aria-hidden
                                        />
                                        Add a code or description so this line
                                        prints with a label.
                                    </p>
                                )}
                            </div>
                        </div>
                    );
                })}

                <div className="bg-muted/40 flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm md:rounded-none md:border-0 md:border-t md:px-2">
                    <span className="font-medium">Total</span>
                    <span
                        aria-live="polite"
                        className="font-semibold md:pr-[2.75rem]"
                    >
                        <Money centavos={total} />
                    </span>
                </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={disabled}
                    onClick={() => addRow()}
                >
                    <Plus /> Add line
                </Button>
                {showPrefill && (
                    <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => update(0, { amount: estimatedTotal })}
                    >
                        Start with one line for the PR total
                    </Button>
                )}
                <p
                    className={cn(
                        'text-muted-foreground text-xs',
                        disabled && 'hidden',
                    )}
                >
                    Enter on the last amount adds a line.
                </p>
            </div>
        </div>
    );
}
