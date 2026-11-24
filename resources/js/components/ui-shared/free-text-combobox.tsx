import { CornerDownLeft } from 'lucide-react';
import { useId, useState } from 'react';
import type { ComponentProps, KeyboardEvent, Ref } from 'react';
import {
    Command,
    CommandGroup,
    CommandItem,
    CommandList,
} from '@/components/ui/command';
import { Input } from '@/components/ui/input';
import {
    Popover,
    PopoverAnchor,
    PopoverContent,
} from '@/components/ui/popover';
import { cn } from '@/lib/utils';

export type ComboboxOption = {
    value: string;
    /** Secondary text shown beside the value and matched by the search. */
    hint?: string | null;
};

type FreeTextComboboxProps = Omit<
    ComponentProps<'input'>,
    'value' | 'onChange' | 'ref'
> & {
    value: string | null;
    onValueChange: (value: string) => void;
    options: ComboboxOption[];
    /** Called after a suggestion is picked (not when free text is kept). */
    onOptionSelect?: (option: ComboboxOption) => void;
    groupHeading?: string;
    maxOptions?: number;
    inputRef?: Ref<HTMLInputElement>;
};

/**
 * Text input with suggestions. Anything typed is a valid value; picking a suggestion
 * fills it in. The first list entry keeps the typed text, so Enter never overwrites it.
 */
export function FreeTextCombobox({
    value,
    onValueChange,
    options,
    onOptionSelect,
    groupHeading = 'Suggestions',
    maxOptions = 50,
    inputRef,
    className,
    disabled,
    onKeyDown,
    onFocus,
    onBlur,
    ...inputProps
}: FreeTextComboboxProps) {
    const [open, setOpen] = useState(false);
    const listId = useId();
    const text = value ?? '';
    const query = text.trim().toLowerCase();

    const matches = options
        .filter(
            (option) =>
                query === '' ||
                option.value.toLowerCase().includes(query) ||
                (option.hint ?? '').toLowerCase().includes(query),
        )
        .slice(0, maxOptions);
    const isExactMatch = matches.some(
        (option) => option.value.toLowerCase() === query,
    );
    const showTypedValue = query !== '' && !isExactMatch && matches.length > 0;
    const isOpen = open && !disabled && matches.length > 0;

    function choose(option: ComboboxOption): void {
        onValueChange(option.value);
        onOptionSelect?.(option);
        setOpen(false);
    }

    function handleKeyDown(event: KeyboardEvent<HTMLInputElement>): void {
        onKeyDown?.(event);

        if (event.defaultPrevented) {
            return;
        }

        if (event.key === 'Escape' && isOpen) {
            event.preventDefault();
            event.stopPropagation();
            setOpen(false);

            return;
        }

        if (event.key === 'Tab') {
            setOpen(false);
        }

        if (!isOpen) {
            if (event.key === 'ArrowDown' && matches.length > 0) {
                event.preventDefault();
                setOpen(true);
            }

            // With the list closed, keys belong to the text field, not to cmdk.
            event.stopPropagation();

            return;
        }

        if (['Home', 'End'].includes(event.key)) {
            event.stopPropagation();
        }
    }

    return (
        <Command
            shouldFilter={false}
            loop
            vimBindings={false}
            className="overflow-visible rounded-none bg-transparent"
        >
            <Popover open={isOpen} onOpenChange={setOpen}>
                <PopoverAnchor asChild>
                    <Input
                        {...inputProps}
                        ref={inputRef}
                        role="combobox"
                        aria-autocomplete="list"
                        aria-expanded={isOpen}
                        aria-controls={isOpen ? listId : undefined}
                        autoComplete="off"
                        disabled={disabled}
                        className={className}
                        value={text}
                        onChange={(event) => {
                            onValueChange(event.target.value);
                            setOpen(true);
                        }}
                        onFocus={(event) => {
                            setOpen(true);
                            onFocus?.(event);
                        }}
                        onBlur={(event) => {
                            setOpen(false);
                            onBlur?.(event);
                        }}
                        onKeyDown={handleKeyDown}
                    />
                </PopoverAnchor>
                <PopoverContent
                    align="start"
                    className="w-(--radix-popover-trigger-width) min-w-64 p-0"
                    onOpenAutoFocus={(event) => event.preventDefault()}
                    onCloseAutoFocus={(event) => event.preventDefault()}
                    // Keep focus in the input while choosing with the mouse.
                    onMouseDown={(event) => event.preventDefault()}
                >
                    <CommandList id={listId}>
                        {showTypedValue && (
                            <CommandItem
                                value={`typed:${text}`}
                                onSelect={() => setOpen(false)}
                            >
                                <CornerDownLeft aria-hidden />
                                <span className="truncate">
                                    Keep “{text.trim()}”
                                </span>
                            </CommandItem>
                        )}
                        <CommandGroup heading={groupHeading}>
                            {matches.map((option) => (
                                <CommandItem
                                    key={option.value}
                                    value={option.value}
                                    onSelect={() => choose(option)}
                                    className={cn(
                                        'flex-col items-start gap-0.5',
                                    )}
                                >
                                    <span className="w-full truncate">
                                        {option.value}
                                    </span>
                                    {option.hint && (
                                        <span className="text-muted-foreground w-full truncate text-xs">
                                            {option.hint}
                                        </span>
                                    )}
                                </CommandItem>
                            ))}
                        </CommandGroup>
                    </CommandList>
                </PopoverContent>
            </Popover>
        </Command>
    );
}
