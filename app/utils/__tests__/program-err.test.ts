import { describe, expect, it } from 'vitest';

import { getTransactionInstructionError, parseInstructionError } from '../program-err';

describe('parseInstructionError', () => {
    it('should return the custom code of an instruction error as a number', () => {
        expect(parseInstructionError({ InstructionError: [2, { Custom: 6040 }] })).toEqual({
            cause: { code: 6040, kind: 'custom' },
            index: 2,
        });
        expect(parseInstructionError({ InstructionError: [2n, { Custom: 6040n }] } as never)).toEqual({
            cause: { code: 6040, kind: 'custom' },
            index: 2,
        });
    });

    it('should return the name and the message of a built-in instruction error', () => {
        expect(parseInstructionError({ InstructionError: [0, 'ComputationalBudgetExceeded'] })).toEqual({
            cause: { kind: 'builtin', message: 'Computational budget exceeded' },
            index: 0,
        });
        expect(parseInstructionError({ InstructionError: [0, { BorshIoError: 'unexpected end' }] })).toEqual({
            cause: { kind: 'builtin', message: 'Failed to serialize or deserialize account data: unexpected end' },
            index: 0,
        });
    });

    it('should return the error name as the message of a built-in error that has no message', () => {
        expect(parseInstructionError({ InstructionError: [1, 'BuiltinProgramsMustConsumeComputeUnits'] })).toEqual({
            cause: { kind: 'builtin', message: 'BuiltinProgramsMustConsumeComputeUnits' },
            index: 1,
        });
        expect(parseInstructionError({ InstructionError: [0, 'BorshIoError'] })).toEqual({
            cause: { kind: 'builtin', message: 'BorshIoError' },
            index: 0,
        });
    });

    it('should return undefined for an error that is not an instruction error', () => {
        expect(parseInstructionError('AccountInUse')).toBeUndefined();
        expect(parseInstructionError({ InsufficientFundsForRent: { account_index: 1 } })).toBeUndefined();
        expect(parseInstructionError({ InstructionError: [0] } as never)).toBeUndefined();
        expect(parseInstructionError(null)).toBeUndefined();
    });
});

describe('getTransactionInstructionError', () => {
    it('should state the custom code of an instruction error', () => {
        expect(getTransactionInstructionError({ InstructionError: [1, { Custom: 0 }] })).toEqual({
            index: 1,
            message: 'custom program error: 0',
        });
    });
});
