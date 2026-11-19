<?php

namespace App\Http\Requests\Budget;

use App\Http\Requests\ListQueryRequest;
use Illuminate\Contracts\Validation\ValidationRule;

class EarmarkQueueRequest extends ListQueryRequest
{
    public const TABS = ['pending', 'earmarked'];

    /**
     * Earmarked-tab status filters; "active" hides deferred and cancelled requests.
     */
    public const STATUS_FILTERS = ['active', 'completed', 'closed', 'all'];

    /**
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            ...parent::rules(),
            'tab' => ['nullable', 'in:'.implode(',', self::TABS)],
            'department' => ['nullable', 'integer', 'exists:departments,id'],
            'status' => ['nullable', 'in:'.implode(',', self::STATUS_FILTERS)],
        ];
    }

    public function tab(): string
    {
        return $this->validated('tab') ?? 'pending';
    }

    public function statusFilter(): string
    {
        return $this->validated('status') ?? 'active';
    }
}
