<?php

use App\Support\Earmark\Money;

test('converts amounts to integer centavos', function (mixed $amount, int $expected) {
    expect(Money::toCentavos($amount))->toBe($expected);
})->with([
    'whole pesos' => ['48200', 4820000],
    'thousands separator' => ['48,200.5', 4820050],
    'two decimals' => ['0.30', 30],
    'float' => [0.1 + 0.2, 30],
    'integer' => [15000, 1500000],
    'third decimal rounds half up' => ['1.005', 101],
    'null' => [null, 0],
    'empty string' => ['', 0],
    'negative' => ['-12.34', -1234],
]);

test('formats centavos as a two-decimal string', function (int $centavos, string $expected) {
    expect(Money::fromCentavos($centavos))->toBe($expected);
})->with([
    [4820050, '48200.50'],
    [5, '0.05'],
    [0, '0.00'],
    [-1234, '-12.34'],
]);
