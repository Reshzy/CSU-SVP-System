<?php

use App\Support\Earmark\ObjectOfExpenditureNormalizer;

test('trims values, drops fully empty rows and formats amounts', function () {
    expect(ObjectOfExpenditureNormalizer::normalize([
        ['code' => ' (5020301000) ', 'description' => ' Office Supplies ', 'amount' => '30000'],
        ['code' => '', 'description' => '   ', 'amount' => null],
        ['code' => null, 'description' => 'Other supplies', 'amount' => ''],
        'not a row',
    ]))->toBe([
        ['code' => '(5020301000)', 'description' => 'Office Supplies', 'amount' => '30000.00'],
        ['code' => null, 'description' => 'Other supplies', 'amount' => null],
    ]);
});

test('stores an empty list as null', function (?array $rows) {
    expect(ObjectOfExpenditureNormalizer::normalize($rows))->toBeNull();
})->with([
    'empty array' => [[]],
    'null' => [null],
    'only empty rows' => [[['code' => ' ', 'description' => '', 'amount' => null]]],
]);

test('sums line amounts in centavos', function () {
    expect(ObjectOfExpenditureNormalizer::sumCentavos([
        ['code' => 'A', 'amount' => '0.10'],
        ['code' => 'B', 'amount' => '0.20'],
        ['code' => 'C', 'amount' => null],
    ]))->toBe(30);
});

test('knows whether any line has an amount', function () {
    expect(ObjectOfExpenditureNormalizer::hasAmounts([['code' => 'A', 'amount' => null]]))->toBeFalse()
        ->and(ObjectOfExpenditureNormalizer::hasAmounts([['code' => 'A', 'amount' => '0']]))->toBeTrue();
});

test('builds the printed line label', function (array $row, string $expected) {
    expect(ObjectOfExpenditureNormalizer::label($row))->toBe($expected);
})->with([
    'code and description' => [['code' => '(5020301000)', 'description' => 'Office Supplies'], '(5020301000). Office Supplies'],
    'code only' => [['code' => '(5020301000)', 'description' => null], '(5020301000)'],
    'description only' => [['code' => null, 'description' => 'Office Supplies'], 'Office Supplies'],
]);
