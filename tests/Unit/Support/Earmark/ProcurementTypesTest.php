<?php

use App\Support\Earmark\ProcurementTypes;
use Illuminate\Support\Carbon;

test('prints the PR line with the procurement type in capitals (shared fixture with the client mirror)', function (?string $procurementType, ?string $prNumber, ?string $createdAt, string $expected) {
    $createdAt = $createdAt === null ? null : Carbon::parse($createdAt);

    expect(ProcurementTypes::purchaseRequestLine($procurementType, $prNumber, $createdAt))->toBe($expected);
})->with(function (): array {
    $cases = json_decode((string) file_get_contents(dirname(__DIR__, 3).'/Fixtures/earmark/purchase-request-line.json'), true);

    return collect($cases)->mapWithKeys(fn (array $case): array => [
        $case['name'] => [$case['procurementType'], $case['prNumber'], $case['createdAt'], $case['expected']],
    ])->all();
});
