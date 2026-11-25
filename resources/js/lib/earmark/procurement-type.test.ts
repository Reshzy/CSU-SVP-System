import { expect, it } from 'vite-plus/test';
import cases from '../../../../tests/Fixtures/earmark/purchase-request-line.json';
import { formatPurchaseRequestLine } from './procurement-type';

// Same fixture as tests/Unit/Support/Earmark/ProcurementTypesTest.php, so the hint never drifts from the document.
it.each(cases)(
    'matches the server for $name',
    ({ procurementType, prNumber, createdAt, expected }) => {
        expect(
            formatPurchaseRequestLine(procurementType, prNumber, createdAt),
        ).toBe(expected);
    },
);
