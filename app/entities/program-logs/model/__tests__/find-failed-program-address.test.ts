import { describe, expect, it } from 'vitest';

import { findFailedProgramAddress } from '../find-failed-program-address';
import { parseProgramLogs } from '../parse-program-logs';

const OUTER = 'JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4';
const CALLED = 'whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc';

describe('findFailedProgramAddress', () => {
    it('should return the called program when its failed line is the first one', () => {
        const logs = parseProgramLogs([
            'Program ComputeBudget111111111111111111111111111111 invoke [1]',
            'Program ComputeBudget111111111111111111111111111111 success',
            `Program ${OUTER} invoke [1]`,
            `Program ${CALLED} invoke [2]`,
            `Program ${CALLED} failed: custom program error: 0x1771`,
            `Program ${OUTER} failed: custom program error: 0x1771`,
        ]);

        expect(findFailedProgramAddress(logs)).toBe(CALLED);
    });

    it('should return undefined when no line names a failed program inside an invocation', () => {
        expect(
            findFailedProgramAddress(parseProgramLogs([`Program ${OUTER} invoke [1]`, `Program ${OUTER} success`])),
        ).toBeUndefined();
        expect(
            findFailedProgramAddress(parseProgramLogs([`Program ${OUTER} failed: custom program error: 0x1`])),
        ).toBeUndefined();
    });
});
