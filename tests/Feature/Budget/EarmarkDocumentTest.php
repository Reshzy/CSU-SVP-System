<?php

use App\Models\PurchaseRequest;
use App\Models\PurchaseRequestActivity;
use App\Services\EarmarkDocument\EarmarkCellMap;
use Database\Seeders\RolePermissionSeeder;
use Illuminate\Testing\TestResponse;
use PhpOffice\PhpSpreadsheet\IOFactory;
use PhpOffice\PhpSpreadsheet\Worksheet\Worksheet;

beforeEach(function () {
    $this->seed(RolePermissionSeeder::class);
});

function earmarkWorkbookSheet(TestResponse $response): Worksheet
{
    return IOFactory::load($response->baseResponse->getFile()->getPathname())->getActiveSheet();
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
        'earmark_object_expenditures' => [
            ['code' => '(5020301000)', 'description' => 'Office Supplies Expense', 'amount' => '300.00'],
            ['code' => '(5020399000)', 'description' => 'Other Supplies Expenses', 'amount' => '200.00'],
        ],
    ]);

    $response = $this->actingAs(earmarkBudgetOfficer())
        ->get(route('budget.purchase-requests.export-earmark', $purchaseRequest))
        ->assertOk()
        ->assertDownload('Earmark-EM-1126-0042.xlsx');

    $sheet = earmarkWorkbookSheet($response);

    expect($sheet->getCell('A6')->getValue())->toBe('EARMARK NO. EM-1126-0042')
        ->and($sheet->getCell('A7')->getValue())->toBe('Dated: November 19, 2026 to December 31, 2026')
        ->and($sheet->getCell('B10')->getValue())->toBe('Regular Agency Fund (01)')
        ->and($sheet->getCell('B14')->getValue())->toBe('SUPPLIES AND MATERIALS PR. NO. 1126.0031 DATED: 11.03.2026')
        ->and($sheet->getCell('A19')->getValue())->toBe('(5020301000). Office Supplies Expense')
        ->and($sheet->getCell('C19')->getValue())->toEqual(300)
        ->and($sheet->getCell('A20')->getValue())->toBe('(5020399000). Other Supplies Expenses')
        ->and($sheet->getCell('C20')->getValue())->toEqual(200)
        ->and($sheet->getCell('A25')->getValue())->toBe('STATUS :  ACTIVE')
        ->and($sheet->getCell('B28')->getValue())->toBe('November 25, 2026');
});

it('prints the approved total on the first line when no line has an amount', function () {
    $purchaseRequest = PurchaseRequest::factory()->earmarked()->create([
        'estimated_total' => 1234.5,
        'earmark_object_expenditures' => [['code' => '(5020301000)', 'description' => 'Office Supplies Expense', 'amount' => null]],
    ]);

    $map = EarmarkCellMap::build($purchaseRequest);

    expect($map['cells']['C19'])->toEqual(1234.5)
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
