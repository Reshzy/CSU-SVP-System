<?php

namespace App\Services\EarmarkDocument;

use App\Models\PurchaseRequest;
use App\Services\PurchaseRequestDescriptionLines;
use PhpOffice\PhpSpreadsheet\IOFactory;
use PhpOffice\PhpSpreadsheet\Shared\Font as FontMetric;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Style\Alignment;
use PhpOffice\PhpSpreadsheet\Style\Font;
use PhpOffice\PhpSpreadsheet\Worksheet\Worksheet;
use RuntimeException;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

/**
 * Writes an EarmarkCellMap into the campus template (storage/app/templates/EarmarkTemplate.xlsx).
 * Long text wraps and grows its row. When the expenditure lines do not fit on one printed page,
 * every further page is its own sheet with a compact header (fund through responsibility center
 * print on page 1 only). Never assigns an earmark number.
 */
class EarmarkExportService
{
    private const int FIRST_LINE_ROW = 19;

    /**
     * Rows 19–23 of the template hold a filled-in sample earmark. Only row 19 is kept as the
     * line row; the rest would otherwise print under the real lines.
     */
    private const int TEMPLATE_LINE_ROWS = 5;

    /**
     * Rows after the last expenditure line: STATUS is at +1, the printed date and page label
     * at +4 and the form code (F-BUD-72301), the last printed row, at +6.
     */
    private const int PRINTED_OFFSET = 4;

    private const int FORM_CODE_OFFSET = 6;

    /**
     * Fund, legal basis, requested by, remarks and the PR line: value in B, wrapped across B:C.
     *
     * @var list<int>
     */
    private const array VALUE_ROWS = [10, 11, 12, 13, 14];

    /**
     * Programs / projects / activities and responsibility center: label and value share A,
     * wrapped across A:C.
     *
     * @var list<int>
     */
    private const array FULL_WIDTH_ROWS = [16, 17];

    private const int FIRST_DETAIL_ROW = 10;

    private const int LAST_DETAIL_ROW = 17;

    private const float A4_HEIGHT_POINTS = 841.89;

    /**
     * Share of the printable height that lines may fill, leaving room for rendering
     * differences between this estimate and Excel.
     */
    private const float PAGE_FILL_RATIO = 0.95;

    private const float MAX_ROW_HEIGHT = 409.5;

    private const float ROW_PADDING = 3.0;

    private const float TEXT_WIDTH_MARGIN = 1.0;

    public function __construct(private PurchaseRequestDescriptionLines $descriptionLines) {}

    public function templatePath(): string
    {
        return storage_path('app/templates/EarmarkTemplate.xlsx');
    }

    /**
     * @param  array<string, mixed>  $overrides  Unsaved form values for a draft export
     *
     * @throws RuntimeException when the template is missing
     */
    public function download(PurchaseRequest $purchaseRequest, array $overrides = [], bool $draft = false): BinaryFileResponse
    {
        $template = $this->templatePath();

        if (! is_readable($template)) {
            throw new RuntimeException('Earmark Excel template is missing.');
        }

        $map = EarmarkCellMap::build($purchaseRequest, $overrides, $draft);

        $spreadsheet = IOFactory::load($template);
        $firstPage = $spreadsheet->getActiveSheet();

        $this->prepareTemplate($firstPage);
        $this->fillHeader($firstPage, $map['cells']);

        $lineHeights = $this->lineHeights($firstPage, $map['lines']);
        $firstBudget = $this->lineBudget($firstPage, continuation: false);
        $continuationBudget = $this->lineBudget($firstPage, continuation: true);
        $pages = $this->paginate($lineHeights, $firstBudget, $continuationBudget);
        $sheets = $this->pageSheets($spreadsheet, $firstPage, count($pages));

        foreach ($sheets as $pageIndex => $sheet) {
            $pageLines = [];

            foreach ($pages[$pageIndex] as $lineIndex) {
                $pageLines[] = [...$map['lines'][$lineIndex], 'height' => $lineHeights[$lineIndex]];
            }

            $budget = $pageIndex === 0 ? $firstBudget : $continuationBudget;

            $this->fillPage($sheet, $pageLines, $pageIndex + 1, count($pages), $map['printed']);

            if (array_sum(array_column($pageLines, 'height')) > $budget) {
                $sheet->getPageSetup()->setFitToPage(true)->setFitToWidth(1)->setFitToHeight(1);
            }
        }

        $spreadsheet->setActiveSheetIndex(0);

        $directory = storage_path('app/temp');

        if (! is_dir($directory)) {
            mkdir($directory, 0755, true);
        }

        $tempPath = $directory.DIRECTORY_SEPARATOR.'EARMARK-'.$purchaseRequest->id.'-'.uniqid().'.xlsx';
        IOFactory::createWriter($spreadsheet, 'Xlsx')->save($tempPath);

        $fileName = $draft || blank($purchaseRequest->earmark_id)
            ? 'Earmark-DRAFT-'.$purchaseRequest->pr_number.'.xlsx'
            : 'Earmark-'.$purchaseRequest->earmark_id.'.xlsx';

        $spreadsheet->disconnectWorksheets();

        return response()
            ->download($tempPath, $fileName)
            ->deleteFileAfterSend(true);
    }

    private function prepareTemplate(Worksheet $sheet): void
    {
        $this->dropCellsBelowPrintArea($sheet);

        $sheet->removeRow(self::FIRST_LINE_ROW + 1, self::TEMPLATE_LINE_ROWS - 1);
        $sheet->setCellValue('A'.self::FIRST_LINE_ROW, null);
        $sheet->setCellValue('C'.self::FIRST_LINE_ROW, null);
    }

    /**
     * Writes the header cells. Their text wraps across the free columns to the right, and a
     * row grows to fit it.
     *
     * @param  array<string, string|null>  $cells
     */
    private function fillHeader(Worksheet $sheet, array $cells): void
    {
        foreach ($cells as $cell => $value) {
            $sheet->setCellValue($cell, $value);
        }

        foreach (self::VALUE_ROWS as $row) {
            $this->wrapRow($sheet, $row, ['B', 'C'], labelColumn: 'A');
        }

        foreach (self::FULL_WIDTH_ROWS as $row) {
            $this->wrapRow($sheet, $row, ['A', 'B', 'C']);
        }
    }

    /**
     * Merges $columns in $row, wraps its text and grows the row to fit. A grown row is
     * top-aligned so its label sits beside the first line of text.
     *
     * @param  list<string>  $columns
     */
    private function wrapRow(Worksheet $sheet, int $row, array $columns, ?string $labelColumn = null): void
    {
        $first = $columns[0];
        $last = $columns[array_key_last($columns)];
        $range = "{$first}{$row}:{$last}{$row}";

        $sheet->mergeCells($range);
        $sheet->getStyle($range)->getAlignment()->setWrapText(true);

        $templateHeight = $this->rowHeight($sheet, $row);
        $height = $this->textHeight(
            (string) $sheet->getCell("{$first}{$row}")->getValue(),
            $this->fontOf($sheet, "{$first}{$row}"),
            $this->textWidth($sheet, $columns),
            $templateHeight,
        );

        if ($height <= $templateHeight) {
            return;
        }

        $sheet->getRowDimension($row)->setRowHeight($height);
        $sheet->getStyle(($labelColumn ?? $first)."{$row}:{$last}{$row}")
            ->getAlignment()
            ->setVertical(Alignment::VERTICAL_TOP);
    }

    /**
     * Printed height of each expenditure line, with its label wrapped across A:B.
     *
     * @param  list<array{label: string, amount: float|null}>  $lines
     * @return list<float>
     */
    private function lineHeights(Worksheet $sheet, array $lines): array
    {
        $font = $this->fontOf($sheet, 'A'.self::FIRST_LINE_ROW);
        $width = $this->textWidth($sheet, ['A', 'B']);
        $minimum = $this->rowHeight($sheet, self::FIRST_LINE_ROW);

        return array_map(
            fn (array $line): float => $this->textHeight($line['label'], $font, $width, $minimum),
            $lines,
        );
    }

    /**
     * Height left for expenditure lines on one printed page, once the header and footer rows
     * of the (one-line) template are placed. Continuation pages hide the detail rows.
     */
    private function lineBudget(Worksheet $sheet, bool $continuation): float
    {
        $margins = $sheet->getPageMargins();
        $scale = ($sheet->getPageSetup()->getScale() ?? 100) / 100;
        $capacity = (self::A4_HEIGHT_POINTS - ($margins->getTop() + $margins->getBottom()) * 72) / $scale * self::PAGE_FILL_RATIO;

        $fixedRows = [
            ...range(1, self::FIRST_LINE_ROW - 1),
            ...range(self::FIRST_LINE_ROW + 1, self::FIRST_LINE_ROW + self::FORM_CODE_OFFSET),
        ];

        if ($continuation) {
            $fixedRows = array_diff($fixedRows, range(self::FIRST_DETAIL_ROW, self::LAST_DETAIL_ROW));
        }

        $fixedHeight = array_sum(array_map(fn (int $row): float => $this->rowHeight($sheet, $row), $fixedRows));

        return $capacity - $fixedHeight;
    }

    /**
     * Splits the lines into printed pages, in order. A page always takes at least one line,
     * so a line taller than a page still prints (its sheet is scaled to fit).
     *
     * @param  list<float>  $heights
     * @return non-empty-list<list<int>>
     */
    private function paginate(array $heights, float $firstBudget, float $continuationBudget): array
    {
        $pages = [];
        $page = [];
        $used = 0.0;
        $budget = $firstBudget;

        foreach ($heights as $index => $height) {
            if ($page !== [] && $used + $height > $budget) {
                $pages[] = $page;
                $page = [];
                $used = 0.0;
                $budget = $continuationBudget;
            }

            $page[] = $index;
            $used += $height;
        }

        $pages[] = $page;

        return $pages;
    }

    /**
     * One sheet per printed page. Pages after the first are copies of the filled header with
     * the detail rows hidden.
     *
     * @return list<Worksheet>
     */
    private function pageSheets(Spreadsheet $spreadsheet, Worksheet $firstPage, int $pageCount): array
    {
        if ($pageCount === 1) {
            return [$firstPage];
        }

        $firstPage->setTitle('Page 1');
        $sheets = [$firstPage];

        for ($pageNumber = 2; $pageNumber <= $pageCount; $pageNumber++) {
            $sheet = clone $firstPage;
            $sheet->setTitle("Page {$pageNumber}");

            for ($row = self::FIRST_DETAIL_ROW; $row <= self::LAST_DETAIL_ROW; $row++) {
                $sheet->getRowDimension($row)->setVisible(false);
            }

            $spreadsheet->addSheet($sheet);
            $sheets[] = $sheet;
        }

        return $sheets;
    }

    /**
     * @param  list<array{label: string, amount: float|null, height: float}>  $lines
     */
    private function fillPage(Worksheet $sheet, array $lines, int $pageNumber, int $pageCount, string $printed): void
    {
        $lineRows = max(count($lines), 1);

        if ($lineRows > 1) {
            $sheet->insertNewRowBefore(self::FIRST_LINE_ROW + 1, $lineRows - 1);
        }

        $templateHeight = $this->rowHeight($sheet, self::FIRST_LINE_ROW);

        foreach ($lines as $offset => $line) {
            $row = self::FIRST_LINE_ROW + $offset;

            $sheet->mergeCells("A{$row}:B{$row}");
            $sheet->getStyle("A{$row}")->getAlignment()->setWrapText(true);
            $sheet->setCellValue("A{$row}", $line['label']);
            $sheet->setCellValue("C{$row}", $line['amount']);

            if ($line['height'] > $templateHeight) {
                $sheet->getRowDimension($row)->setRowHeight($line['height']);
                $sheet->getStyle("A{$row}:C{$row}")->getAlignment()->setVertical(Alignment::VERTICAL_TOP);
            }
        }

        $lastLineRow = self::FIRST_LINE_ROW + $lineRows - 1;
        $printedRow = $lastLineRow + self::PRINTED_OFFSET;

        $sheet->setCellValue("B{$printedRow}", $printed);
        $sheet->setCellValue("C{$printedRow}", "Page {$pageNumber} of {$pageCount}");
        $sheet->getPageSetup()->setPrintArea('A1:C'.($lastLineRow + self::FORM_CODE_OFFSET));
    }

    private function textHeight(string $text, Font $font, float $width, float $minimum): float
    {
        $lineCount = count($this->descriptionLines->lines($text, $font, $width));
        $height = $lineCount * FontMetric::getDefaultRowHeightByFont($font) + self::ROW_PADDING;

        return min(self::MAX_ROW_HEIGHT, max($minimum, $height));
    }

    /**
     * @param  list<string>  $columns
     */
    private function textWidth(Worksheet $sheet, array $columns): float
    {
        $width = array_sum(array_map(
            fn (string $column): float => $sheet->getColumnDimension($column)->getWidth(),
            $columns,
        ));

        return max(1, $width - self::TEXT_WIDTH_MARGIN);
    }

    /**
     * A detached copy of a cell's font, safe to measure with after other style lookups.
     */
    private function fontOf(Worksheet $sheet, string $coordinate): Font
    {
        $source = $sheet->getStyle($coordinate)->getFont();

        return (new Font)
            ->setName($source->getName() ?? 'Arial')
            ->setSize($source->getSize() ?? 10)
            ->setBold((bool) $source->getBold());
    }

    private function rowHeight(Worksheet $sheet, int $row): float
    {
        $height = $sheet->getRowDimension($row)->getRowHeight();

        if ($height >= 0) {
            return $height;
        }

        return FontMetric::getDefaultRowHeightByFont($sheet->getParentOrThrow()->getDefaultStyle()->getFont());
    }

    /**
     * The template has a stray value far below the printed form (A4321). Row insertion walks
     * every row down to it, doubling memory, so cells outside the print area are dropped.
     */
    private function dropCellsBelowPrintArea(Worksheet $sheet): void
    {
        $printArea = $sheet->getPageSetup()->getPrintArea();

        if (preg_match('/(\d+)$/', $printArea, $matches) !== 1) {
            return;
        }

        $lastPrintedRow = (int) $matches[1];
        $cells = $sheet->getCellCollection();

        foreach ($cells->getCoordinates() as $coordinate) {
            if ((int) preg_replace('/\D/', '', $coordinate) > $lastPrintedRow) {
                $cells->delete($coordinate);
            }
        }

        $sheet->garbageCollect();
    }
}
