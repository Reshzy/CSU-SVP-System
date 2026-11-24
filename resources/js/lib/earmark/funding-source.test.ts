import { expect, it } from 'vite-plus/test';
import cases from '../../../../tests/Fixtures/earmark/funding-source.json';
import { formatFundingSource } from './funding-source';

// Same fixture as tests/Unit/Support/Earmark/FundingSourceTest.php, so the preview never drifts from the server.
it.each(cases)(
    'matches the server for $name',
    ({ code, details, expected }) => {
        expect(formatFundingSource(code, details)).toBe(expected);
    },
);
