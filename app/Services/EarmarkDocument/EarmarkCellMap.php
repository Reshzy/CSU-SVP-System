<?php

namespace App\Services\EarmarkDocument;

use App\Models\PurchaseRequest;
use App\Support\Earmark\EarmarkAttributes;
use App\Support\Earmark\Money;
use App\Support\Earmark\ObjectOfExpenditureNormalizer;
use Illuminate\Support\Carbon;

/**
 * Builds the cell values of the earmark document (form F-BUD-72301) without touching the
 * template, so the .xlsx export and the in-app preview always show the same content.
 */
class EarmarkCellMap
{
    public const FIRST_LINE_ROW = 19;

    public const PRINTED_DATE_ROW = 27;

    public const DRAFT_NUMBER = 'DRAFT — NOT AN APPROVED EARMARK';

    /**
     * @param  array<string, mixed>  $overrides  Unsaved form values (validated earmark input keys)
     * @return array{
     *     cells: array<string, string|float|null>,
     *     lines: list<array{label: string, amount: float|null}>,
     *     warnings: list<string>
     * }
     */
    public static function build(PurchaseRequest $purchaseRequest, array $overrides = [], bool $draft = false): array
    {
        $purchaseRequest->loadMissing('requester:id,name');

        $source = clone $purchaseRequest;
        $source->forceFill(EarmarkAttributes::fromInput($purchaseRequest, $overrides));

        $lines = self::lines($source);
        $warnings = self::warnings($source);
        $offset = max(count($lines) - 1, 0);

        $cells = [
            'A6' => 'EARMARK NO. '.($draft || blank($source->earmark_id) ? self::DRAFT_NUMBER : $source->earmark_id),
            'A7' => self::datedLine($source),
            'B10' => $source->funding_source,
            'B11' => $source->legal_basis,
            'B12' => $source->requester?->name,
            'B13' => $source->current_step_notes,
            'B14' => self::purchaseRequestLine($source),
            'A16' => 'Programs / Projects / Activities :    '.($source->earmark_programs_activities ?? ''),
            'A17' => '                  Responsibility Center :   '.($source->earmark_responsibility_center ?? ''),
        ];

        foreach ($lines as $index => $line) {
            $row = self::FIRST_LINE_ROW + $index;
            $cells["A{$row}"] = $line['label'];
            $cells["C{$row}"] = $line['amount'];
        }

        $cells['B'.(self::PRINTED_DATE_ROW + $offset)] = now()->format('F j, Y');

        return ['cells' => $cells, 'lines' => $lines, 'warnings' => $warnings];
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

    /**
     * "[{title}, ]PR. NO. {number}[ DATED: {m.d.Y}]", with PR-MMYY-#### shown as PR.MMYY.####.
     */
    private static function purchaseRequestLine(PurchaseRequest $source): string
    {
        $number = (string) $source->pr_number;

        if (preg_match('/^PR-\d{4}-(\d{4})$/', $number, $matches) === 1 && $source->created_at !== null) {
            $number = 'PR.'.$source->created_at->format('my').'.'.$matches[1];
        }

        $line = 'PR. NO. '.$number;

        if ($source->created_at !== null) {
            $line .= ' DATED: '.$source->created_at->format('m.d.Y');
        }

        return filled($source->pr_title) ? "{$source->pr_title}, {$line}" : $line;
    }
}
