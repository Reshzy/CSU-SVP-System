import type { ComponentProps } from 'react';
import { FreeTextCombobox } from '@/components/ui-shared/free-text-combobox';
import type { CodeSuggestion } from '@/types/earmark';

type OoeCodeComboboxProps = Omit<
    ComponentProps<typeof FreeTextCombobox>,
    'options' | 'onOptionSelect'
> & {
    suggestions: CodeSuggestion[];
    /** Called with the picked code and its most recent description. */
    onSuggestionPick: (code: string, description: string | null) => void;
};

/** Account code cell: codes used on earlier earmarks, most used first; free text allowed. */
export function OoeCodeCombobox({
    suggestions,
    onSuggestionPick,
    ...props
}: OoeCodeComboboxProps) {
    return (
        <FreeTextCombobox
            {...props}
            groupHeading="Codes used on earlier earmarks"
            options={suggestions.map((suggestion) => ({
                value: suggestion.code,
                hint: suggestion.description,
            }))}
            onOptionSelect={(option) =>
                onSuggestionPick(option.value, option.hint ?? null)
            }
        />
    );
}
