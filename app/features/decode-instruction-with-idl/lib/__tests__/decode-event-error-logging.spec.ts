import type { RootNode } from 'codama';
import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
    decodeEventWithIdl: vi.fn(),
    instructionIsSelfCPI: vi.fn(() => true),
    loggerError: vi.fn(),
}));

vi.mock('@explorer/idl-decode/codama', () => ({ decodeEventWithIdl: mocks.decodeEventWithIdl }));
vi.mock('@/app/shared/lib/logger', () => ({ Logger: { error: mocks.loggerError } }));
vi.mock('@utils/anchor', async importOriginal => ({
    ...(await importOriginal<typeof import('@utils/anchor')>()),
    instructionIsSelfCPI: mocks.instructionIsSelfCPI,
}));

import { decodeCodamaProgramEvents } from '../decode-codama-program-events';
import { decodeSelfCpiEvent } from '../decode-self-cpi-event';

const ROOT = {} as RootNode;

afterEach(() => vi.clearAllMocks());

describe('event decode error logging', () => {
    describe('decodeCodamaProgramEvents', () => {
        it('should log the decode errors of a Program data payload that no event decodes but keep its bytes', () => {
            mocks.decodeEventWithIdl.mockReturnValue({ errors: [new Error('decode failed')], kind: 'unknown' });

            const result = decodeCodamaProgramEvents(
                [{ data: Buffer.from([1, 2, 3]).toString('base64'), kind: 'data' }],
                ROOT,
            );

            expect(result).toEqual([{ data: new Uint8Array([1, 2, 3]), kind: 'unknown' }]);
            expect(mocks.loggerError).toHaveBeenCalledTimes(1);
        });

        it('should not log when there are no decode errors', () => {
            mocks.decodeEventWithIdl.mockReturnValue({ errors: [], kind: 'unknown' });

            decodeCodamaProgramEvents([{ data: Buffer.from([1, 2, 3]).toString('base64'), kind: 'data' }], ROOT);

            expect(mocks.loggerError).not.toHaveBeenCalled();
        });
    });

    describe('decodeSelfCpiEvent', () => {
        it('should log the decode errors of a self-CPI event that fails to decode', () => {
            mocks.decodeEventWithIdl.mockReturnValue({ errors: [new Error('decode failed')], kind: 'unknown' });

            const result = decodeSelfCpiEvent(new Uint8Array(16), ROOT);

            expect(result).toBeUndefined();
            expect(mocks.loggerError).toHaveBeenCalledTimes(1);
        });
    });
});
