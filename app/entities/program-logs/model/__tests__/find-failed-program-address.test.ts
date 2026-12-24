import { gen } from '@__fixtures__/gen';
import { describe, expect, it } from 'vitest';

import { findFailedProgramAddress } from '../find-failed-program-address';
import { parseProgramLogs } from '../parse-program-logs';

const OUTER = gen.address(1);
const CALLED = gen.address(2);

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
