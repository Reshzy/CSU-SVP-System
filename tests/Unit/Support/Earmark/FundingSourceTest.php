<?php

use App\Support\Earmark\FundingSource;

test('lists presets for every cluster', function () {
    expect(FundingSource::presets())->toHaveKeys(['01', '05', '06', '07'])
        ->and(FundingSource::presets()['01'])->toBe(['General Fund - New General Appropriations - Specific Budget of National'])
        ->and(FundingSource::presets()['05'])->toBe([]);
});

test('formats the printed fund string (shared fixture with the client mirror)', function (?string $code, ?string $details, ?string $expected) {
    expect(FundingSource::format($code, $details))->toBe($expected);
})->with(function (): array {
    $cases = json_decode((string) file_get_contents(dirname(__DIR__, 3).'/Fixtures/earmark/funding-source.json'), true);

    return collect($cases)->mapWithKeys(fn (array $case): array => [
        $case['name'] => [$case['code'], $case['details'], $case['expected']],
    ])->all();
});
