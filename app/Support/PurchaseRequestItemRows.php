<?php

namespace App\Support;

use App\Models\PurchaseRequestItem;
use App\Support\Earmark\Money;
use Illuminate\Support\Collection;

/**
 * Purchase request items as the read-only item tables show them (`PrItemRow` in TypeScript).
 * Money is sent as two-decimal strings, never floats.
 */
class PurchaseRequestItemRows
{
    /**
     * Lots with their children nested, then standalone items, in entry order.
     *
     * @param  Collection<int, PurchaseRequestItem>  $items
     * @return list<array{id: int, kind: 'item'|'lot'|'lot_child', name: string, unit: string|null, quantity: int, unit_cost: string, total_cost: string, children: list<array<string, mixed>>}>
     */
    public static function from(Collection $items): array
    {
        $children = $items->whereNotNull('parent_lot_id')->groupBy('parent_lot_id');

        return $items
            ->whereNull('parent_lot_id')
            ->sortBy('id')
            ->map(fn (PurchaseRequestItem $item): array => [
                ...self::row($item),
                'children' => $item->is_lot
                    ? $children->get($item->id, collect())->sortBy('id')->map(fn (PurchaseRequestItem $child): array => self::row($child))->values()->all()
                    : [],
            ])
            ->values()
            ->all();
    }

    /**
     * @return array{id: int, kind: 'item'|'lot'|'lot_child', name: string, unit: string|null, quantity: int, unit_cost: string, total_cost: string}
     */
    private static function row(PurchaseRequestItem $item): array
    {
        $unitCost = Money::toCentavos($item->estimated_unit_cost);

        return [
            'id' => $item->id,
            'kind' => $item->is_lot ? 'lot' : ($item->parent_lot_id !== null ? 'lot_child' : 'item'),
            'name' => $item->is_lot ? ($item->lot_name ?? $item->item_name ?? 'Lot') : ($item->item_name ?? ''),
            'unit' => $item->is_lot ? 'lot' : $item->unit_of_measure,
            'quantity' => $item->quantity_requested,
            'unit_cost' => Money::fromCentavos($unitCost),
            'total_cost' => Money::fromCentavos($unitCost * (int) $item->quantity_requested),
        ];
    }
}
