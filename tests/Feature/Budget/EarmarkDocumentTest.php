<?php

use App\Models\PurchaseRequest;
use App\Models\PurchaseRequestActivity;
use App\Models\User;
use App\Services\EarmarkDocument\EarmarkCellMap;
use Database\Seeders\RolePermissionSeeder;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;
use PhpOffice\PhpSpreadsheet\IOFactory;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Worksheet\Worksheet;

beforeEach(function () {
    $this->seed(RolePermissionSeeder::class);
});

function earmarkWorkbook(TestResponse $response): Spreadsheet
{
    return IOFactory::load($response->baseResponse->getFile()->getPathname());
}

function earmarkWorkbookSheet(TestResponse $response): Worksheet
{
    return earmarkWorkbook($response)->getActiveSheet();
}

it('exports the approved earmark into the template', function () {
    $this->travelTo(now()->setDate(2026, 11, 25));
    $purchaseRequest = PurchaseRequest::factory()->earmarked()->create([
        'earmark_id' => 'EM-1126-0042',
        'earmark_date' => '2026-11-19',
        'earmark_date_to' => '2026-12-31',
        'procurement_type' => 'Supplies and Materials',
        'pr_number' => 'PR-1126-0031',
        'created_at' => '2026-11-03 09:00:00',
        'requester_id' => User::factory()->create(['name' => 'Dr. Manny S. Alipio'])->id,
        'current_step_notes' => 'For resupply',
        'earmark_responsibility_center' => 'Office of the University President',
        'earmark_object_expenditures' => [
            ['code' => '(5020301000)', 'description' => 'Office Supplies Expense', 'amount' => '300.00'],
            ['code' => '(5020399000)', 'description' => 'Other Supplies Expenses', 'amount' => '200.00'],
        ],
    ]);

    $response = $this->actingAs(earmarkBudgetOfficer())
        ->get(route('budget.purchase-requests.export-earmark', $purchaseRequest))
        ->assertOk()
        ->assertDownload('Earmark-EM-1126-0042.xlsx');

    $workbook = earmarkWorkbook($response);
    $sheet = $workbook->getActiveSheet();

    expect($workbook->getSheetCount())->toBe(1)
        ->and($sheet->getCell('A6')->getValue())->toBe('EARMARK NO. EM-1126-0042')
        ->and($sheet->getCell('A7')->getValue())->toBe('Dated: November 19, 2026 to December 31, 2026')
        ->and($sheet->getCell('B10')->getValue())->toBe('Regular Agency Fund (01)')
        ->and($sheet->getCell('B12')->getValue())->toBe('DR. MANNY S. ALIPIO')
        ->and($sheet->getCell('B13')->getValue())->toBe('FOR RESUPPLY')
        ->and($sheet->getCell('A17')->getValue())->toEndWith('Responsibility Center :   OFFICE OF THE UNIVERSITY PRESIDENT')
        ->and($sheet->getCell('B14')->getValue())->toBe('SUPPLIES AND MATERIALS PR. NO. 1126.0031 DATED: 11.03.2026')
        ->and($sheet->getCell('A19')->getValue())->toBe('(5020301000). Office Supplies Expense')
        ->and($sheet->getCell('C19')->getValue())->toEqual(300)
        ->and($sheet->getCell('A20')->getValue())->toBe('(5020399000). Other Supplies Expenses')
        ->and($sheet->getCell('C20')->getValue())->toEqual(200)
        ->and($sheet->getCell('A21')->getValue())->toBe('STATUS :  ACTIVE')
        ->and($sheet->getCell('B24')->getValue())->toBe('NOVEMBER 25, 2026')
        ->and($sheet->getCell('C24')->getValue())->toBe('Page 1 of 1')
        ->and($sheet->getCell('A26')->getValue())->toBe('F-BUD-72301')
        ->and($sheet->getPageSetup()->getPrintArea())->toBe('A1:C26');
});

it('wraps long header text and line labels and grows their rows', function () {
    $remarks = trim(Str::repeat('For the conduct of the university-wide research seminar and workshop. ', 9));
    $programs = trim(Str::repeat('Advanced Education Program, Research Program and Extension Services. ', 6));
    $description = trim(Str::repeat('Other Supplies and Materials Expenses for the laboratory. ', 4));
    $purchaseRequest = PurchaseRequest::factory()->earmarked()->create([
        'current_step_notes' => $remarks,
        'earmark_programs_activities' => $programs,
        'earmark_object_expenditures' => [
            ['code' => '(5020399000)', 'description' => $description, 'amount' => '500.00'],
        ],
    ]);

    $sheet = earmarkWorkbookSheet(
        $this->actingAs(earmarkBudgetOfficer())
            ->get(route('budget.purchase-requests.export-earmark', $purchaseRequest))
            ->assertOk()
    );

    expect($sheet->getCell('B13')->getValue())->toBe(Str::upper($remarks))
        ->and($sheet->getCell('A16')->getValue())->toEndWith($programs)
        ->and($sheet->getCell('A19')->getValue())->toBe("(5020399000). {$description}")
        ->and($sheet->getMergeCells())->toHaveKeys(['B13:C13', 'A16:C16', 'A19:B19'])
        ->and($sheet->getStyle('B13')->getAlignment()->getWrapText())->toBeTrue()
        ->and($sheet->getStyle('A16')->getAlignment()->getWrapText())->toBeTrue()
        ->and($sheet->getStyle('A19')->getAlignment()->getWrapText())->toBeTrue()
        ->and($sheet->getRowDimension(13)->getRowHeight())->toBeGreaterThan(40.5)
        ->and($sheet->getRowDimension(16)->getRowHeight())->toBeGreaterThan(30)
        ->and($sheet->getRowDimension(19)->getRowHeight())->toBeGreaterThan(22.5);
});

it('splits many expenditure lines across page sheets with a compact header after page one', function () {
    $rows = array_map(
        fn (int $number): array => ['code' => sprintf('(50203%05d)', $number), 'description' => "Supplies line {$number}", 'amount' => '10.00'],
        range(1, 40),
    );
    $purchaseRequest = PurchaseRequest::factory()->earmarked()->create([
        'earmark_id' => 'EM-1126-0050',
        'earmark_object_expenditures' => $rows,
    ]);

    $workbook = earmarkWorkbook(
        $this->actingAs(earmarkBudgetOfficer())
            ->get(route('budget.purchase-requests.export-earmark', $purchaseRequest))
            ->assertOk()
    );

    $pageCount = $workbook->getSheetCount();
    $printedLabels = [];

    expect($pageCount)->toBeGreaterThan(1);

    foreach ($workbook->getAllSheets() as $index => $sheet) {
        $pageNumber = $index + 1;
        $statusRow = 19;

        while ($statusRow < 200 && $sheet->getCell("A{$statusRow}")->getValue() !== 'STATUS :  ACTIVE') {
            $printedLabels[] = $sheet->getCell("A{$statusRow}")->getValue();
            $statusRow++;
        }

        expect($sheet->getTitle())->toBe("Page {$pageNumber}")
            ->and($sheet->getCell('A6')->getValue())->toBe('EARMARK NO. EM-1126-0050')
            ->and($sheet->getCell('C'.($statusRow + 3))->getValue())->toBe("Page {$pageNumber} of {$pageCount}")
            ->and($sheet->getPageSetup()->getPrintArea())->toBe('A1:C'.($statusRow + 5))
            ->and($sheet->getRowDimension(13)->getVisible())->toBe($pageNumber === 1)
            ->and($sheet->getRowDimension(16)->getVisible())->toBe($pageNumber === 1);
    }

    expect($printedLabels)->toBe(array_map(
        fn (array $row): string => "{$row['code']}. {$row['description']}",
        $rows,
    ));
});

it('prints the approved total on the first line when no line has an amount', function () {
    $purchaseRequest = PurchaseRequest::factory()->earmarked()->create([
        'estimated_total' => 1234.5,
        'earmark_object_expenditures' => [['code' => '(5020301000)', 'description' => 'Office Supplies Expense', 'amount' => null]],
    ]);

    $map = EarmarkCellMap::build($purchaseRequest);

    expect($map['lines'][0]['amount'])->toEqual(1234.5)
        ->and($map['warnings'])->toBe(['No line amounts: the approved total prints on the first line.']);
});

it('returns 404 when exporting a request that has no earmark number', function () {
    $purchaseRequest = earmarkPendingRequest();

    $this->actingAs(earmarkBudgetOfficer())
        ->get(route('budget.purchase-requests.export-earmark', $purchaseRequest))
        ->assertNotFound();

    expect($purchaseRequest->fresh()->earmark_id)->toBeNull();
});

it('previews unsaved values without writing anything', function () {
    $this->travelTo(now()->setDate(2026, 11, 25));
    $purchaseRequest = earmarkPendingRequest();
    $activityCount = PurchaseRequestActivity::query()->count();

    $this->actingAs(earmarkBudgetOfficer())
        ->postJson(route('budget.purchase-requests.earmark-preview', $purchaseRequest), [
            'fund_cluster_code' => '06',
            'procurement_type' => 'Garden tools',
            'legal_basis' => 'Section 86 of RA 9184',
            'approved_budget_total' => '48200',
            'earmark_object_expenditures' => [['code' => '(5020301000)', 'description' => 'Office Supplies Expense', 'amount' => '48200']],
        ])
        ->assertOk()
        ->assertJsonPath('cells.A6', 'EARMARK NO. DRAFT — NOT AN APPROVED EARMARK')
        ->assertJsonPath('cells.B10', 'Internally Generated Income (IGE) (06)')
        ->assertJsonPath('cells.B11', 'Section 86 of RA 9184')
        ->assertJsonPath('cells.B14', fn (string $line): bool => str_starts_with($line, 'GARDEN TOOLS PR. NO. '))
        ->assertJsonPath('lines.0.label', '(5020301000). Office Supplies Expense')
        ->assertJsonPath('printed', 'NOVEMBER 25, 2026')
        ->assertJsonPath('warnings', []);

    $purchaseRequest->refresh();

    expect($purchaseRequest->earmark_id)->toBeNull()
        ->and($purchaseRequest->fund_cluster_code)->toBe('01')
        ->and($purchaseRequest->procurement_type)->toBeNull()
        ->and(PurchaseRequestActivity::query()->count())->toBe($activityCount);
});

it('rejects invalid preview input with a 422', function () {
    $this->actingAs(earmarkBudgetOfficer())
        ->postJson(route('budget.purchase-requests.earmark-preview', earmarkPendingRequest()), ['fund_cluster_code' => '99'])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['fund_cluster_code' => 'The selected fund cluster is invalid.']);
});

it('downloads a watermarked draft without assigning an earmark number', function () {
    $purchaseRequest = earmarkPendingRequest(['pr_number' => 'PR-1126-0004']);

    $response = $this->actingAs(earmarkBudgetOfficer())
        ->post(route('budget.purchase-requests.earmark-draft-export', $purchaseRequest), [
            'legal_basis' => 'Unsaved legal basis',
        ])
        ->assertOk()
        ->assertDownload('Earmark-DRAFT-PR-1126-0004.xlsx');

    $sheet = earmarkWorkbookSheet($response);

    expect($sheet->getCell('A6')->getValue())->toBe('EARMARK NO. DRAFT — NOT AN APPROVED EARMARK')
        ->and($sheet->getCell('B11')->getValue())->toBe('Unsaved legal basis')
        ->and($purchaseRequest->fresh()->earmark_id)->toBeNull();
});

it('answers an invalid draft export with a 422 when the client accepts JSON', function () {
    $this->actingAs(earmarkBudgetOfficer())
        ->post(
            route('budget.purchase-requests.earmark-draft-export', earmarkPendingRequest()),
            ['fund_cluster_code' => '99'],
            ['Accept' => 'application/json, application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
        )
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['fund_cluster_code' => 'The selected fund cluster is invalid.']);
});

it('forbids the draft export once the request has left review', function () {
    $this->actingAs(earmarkBudgetOfficer())
        ->post(route('budget.purchase-requests.earmark-draft-export', PurchaseRequest::factory()->earmarked()->create()))
        ->assertForbidden();
});
