<?php

namespace App\Enums;

/**
 * Category of procurement chosen by the Budget Office when earmarking (`purchase_requests.procurement_type`).
 */
enum ProcurementType: string
{
    case SuppliesMaterials = 'supplies_materials';
    case Equipment = 'equipment';
    case Infrastructure = 'infrastructure';
    case Services = 'services';
    case ConsultingServices = 'consulting_services';

    public function label(): string
    {
        return match ($this) {
            self::SuppliesMaterials => 'Supplies / Materials',
            self::Equipment => 'Equipment',
            self::Infrastructure => 'Infrastructure',
            self::Services => 'Services',
            self::ConsultingServices => 'Consulting services',
        };
    }

    /**
     * @return list<array{value: string, label: string}>
     */
    public static function options(): array
    {
        return array_map(
            fn (self $type): array => ['value' => $type->value, 'label' => $type->label()],
            self::cases(),
        );
    }
}
