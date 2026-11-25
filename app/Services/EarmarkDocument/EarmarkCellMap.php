<?php

namespace App\Services\EarmarkDocument;

use App\Models\PurchaseRequest;
use App\Support\Earmark\EarmarkAttributes;
use App\Support\Earmark\Money;
use App\Support\Earmark\ObjectOfExpenditureNormalizer;
use App\Support\Earmark\ProcurementTypes;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;

/**
 * Builds the content of the earmark document (form F-BUD-72301) without touching the
 * template, so the .xlsx export and the in-app preview always show the same content.
 * Header cells sit at the same address on every printed page; the expenditure lines and
 * the printed date are placed by the export, which decides how lines split across pages.
 */
class EarmarkCellMap
{
    public const DRAFT_NUMBER = 'DRAFT — NOT AN APPROVED EARMARK';

    /**
     * @param  array<string, mixed>  $overrides  Unsaved form values (validated earmark input keys)
     * @return array{
     *     cells: array<string, string|null>,
     *     lines: list<array{label: string, amount: float|null}>,
     *     printed: string,
     *     warnings: list<string>
     * }
     */
    public static function build(PurchaseRequest $purchaseRequest, array $overrides = [], bool $draft = false): array
    {
        $purchaseRequest->loadMissing('requester:id,name');

        $source = clone $purchaseRequest;
        $source->forceFill(EarmarkAttributes::fromInput($purchaseRequest, $overrides));

        $cells = [
            'A6' => 'EARMARK NO. '.($draft || blank($source->earmark_id) ? self::DRAFT_NUMBER : $source->earmark_id),
            'A7' => self::datedLine($source),
            'B10' => $source->funding_source,
            'B11' => $source->legal_basis,
            'B12' => self::upper($source->requester?->name),
            'B13' => self::upper($source->current_step_notes),
            'B14' => ProcurementTypes::purchaseRequestLine($source->procurement_type, $source->pr_number, $source->created_at),
            'A16' => 'Programs / Projects / Activities :    '.($source->earmark_programs_activities ?? ''),
            'A17' => '                  Responsibility Center :   '.self::upper($source->earmark_responsibility_center),
        ];

        return [
            'cells' => $cells,
            'lines' => self::lines($source),
            'printed' => Str::upper(now()->format('F j, Y')),
            'warnings' => self::warnings($source),
        ];
    }

    /**
     * One printed line per expenditure row. With no row amounts, the approved total prints on
     * the first line; with no rows at all, a single unlabeled line carries the total.
     *
     * @return list<array{label: string, amount: float|null}>
     */
    private static function lines(PurchaseRequest $source): array
    {
        $rows = ObjectOfExpenditureNormalizer::normalize($source->earmark_object_expenditures) ?? [];
        $total = Money::toCentavos($source->estimated_total) / 100;

        if ($rows === []) {
            return [['label' => '', 'amount' => $total]];
        }

        $hasAmounts = ObjectOfExpenditureNormalizer::hasAmounts($rows);

        return array_map(
            fn (array $row, int $index): array => [
                'label' => ObjectOfExpenditureNormalizer::label($row),
                'amount' => $hasAmounts
                    ? ($row['amount'] === null ? null : Money::toCentavos($row['amount']) / 100)
                    : ($index === 0 ? $total : null),
            ],
            $rows,
            array_keys($rows),
        );
    }

    /**
     * @return list<string>
     */
    private static function warnings(PurchaseRequest $source): array
    {
        $rows = $source->earmark_object_expenditures;

        if (blank($rows)) {
            return ['No object of expenditure lines: the approved total prints without a label.'];
        }

        if (! ObjectOfExpenditureNormalizer::hasAmounts($rows)) {
            return ['No line amounts: the approved total prints on the first line.'];
        }

        if (ObjectOfExpenditureNormalizer::sumCentavos($rows) !== Money::toCentavos($source->estimated_total)) {
            return ['The line total differs from the approved total.'];
        }

        return [];
    }

    private static function upper(?string $value): ?string
    {
        return $value === null ? null : Str::upper($value);
    }

    private static function datedLine(PurchaseRequest $source): string
    {
        $dated = $source->earmark_date ?? today();
        $line = 'Dated: '.$dated->format('F j, Y');

        $to = $source->earmark_date_to;

        if ($to !== null) {
            $line .= ' to '.Carbon::parse($to)->format('F j, Y');
        }

        return $line;
    }
}
