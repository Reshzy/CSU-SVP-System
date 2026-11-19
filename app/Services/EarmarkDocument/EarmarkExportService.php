<?php

namespace App\Services\EarmarkDocument;

use App\Models\PurchaseRequest;
use PhpOffice\PhpSpreadsheet\IOFactory;
use PhpOffice\PhpSpreadsheet\Worksheet\Worksheet;
use RuntimeException;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

/**
 * Writes an EarmarkCellMap into the campus template (storage/app/templates/EarmarkTemplate.xlsx).
 * Never assigns an earmark number.
 */
class EarmarkExportService
{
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
        $sheet = $spreadsheet->getActiveSheet();

        $this->dropCellsBelowPrintArea($sheet);

        $extraLines = count($map['lines']) - 1;

        if ($extraLines > 0) {
            $sheet->insertNewRowBefore(EarmarkCellMap::FIRST_LINE_ROW + 1, $extraLines);
        }

        foreach ($map['cells'] as $cell => $value) {
            $sheet->setCellValue($cell, $value);
        }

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
