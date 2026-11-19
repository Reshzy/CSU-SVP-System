<?php

use App\Support\Earmark\FundingSource;

test('formats the printed fund string for each cluster', function (?string $code, ?string $details, ?string $expected) {
    expect(FundingSource::format($code, $details))->toBe($expected);
})->with([
    'regular agency fund' => ['01', null, 'Regular Agency Fund (01)'],
    'with details' => ['01', 'General Fund - New General Appropriations', 'Regular Agency Fund - General Fund - New General Appropriations (01)'],
    'off-budgetary funds' => ['05', '', 'Off-Budgetary Funds (05)'],
    'internally generated income' => ['06', '  Canteen  ', 'Internally Generated Income (IGE) - Canteen (06)'],
    'trust receipts' => ['07', null, 'Trust Receipts (07)'],
    'details ending in a code' => ['05', 'Special Trust Fund (05)', 'Off-Budgetary Funds - Special Trust Fund (05)'],
    'details that are only a code' => ['01', '(01)', 'Regular Agency Fund (01)'],
    'no cluster' => [null, 'General Fund', null],
    'unknown cluster' => ['99', null, null],
]);

test('lists presets for every cluster', function () {
    expect(FundingSource::presets())->toHaveKeys(['01', '05', '06', '07'])
        ->and(FundingSource::presets()['01'])->toBe(['General Fund - New General Appropriations - Specific Budget of National'])
        ->and(FundingSource::presets()['05'])->toBe([]);
});
