<?php

namespace App\Http\Requests\Ceo;

use App\Http\Requests\ListQueryRequest;
use Illuminate\Contracts\Validation\ValidationRule;

class PurchaseRequestQueueRequest extends ListQueryRequest
{
    public const TABS = ['pending', 'decided'];

    /**
     * Decided-tab filters on the CEO's own decision; none means both.
     */
    public const DECISION_FILTERS = ['approved', 'deferred'];

    /**
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            ...parent::rules(),
            'tab' => ['nullable', 'in:'.implode(',', self::TABS)],
            'department' => ['nullable', 'integer', 'exists:departments,id'],
            'decision' => ['nullable', 'in:'.implode(',', self::DECISION_FILTERS)],
        ];
    }

    public function tab(): string
    {
        return $this->validated('tab') ?? 'pending';
    }

    /**
     * @return 'approved'|'deferred'|null
     */
    public function decisionFilter(): ?string
    {
        return $this->validated('decision');
    }
}
