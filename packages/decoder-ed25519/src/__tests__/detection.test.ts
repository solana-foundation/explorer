import { describe, expect, it } from 'vitest';

import { resolveEd25519InstructionName } from '../detection';
import { ED25519_PROGRAM_ADDRESS } from '../program-ids';

const SYSTEM_PROGRAM_ID = '11111111111111111111111111111111';

const HEADER = Uint8Array.of(1, 0);

describe('resolveEd25519InstructionName', () => {
    it('should name an instruction of the Ed25519 program', () => {
        expect(resolveEd25519InstructionName(ED25519_PROGRAM_ADDRESS, HEADER)).toBe('Verify Signature');
    });

    it('should return undefined for data shorter than the header', () => {
        expect(resolveEd25519InstructionName(ED25519_PROGRAM_ADDRESS, Uint8Array.of(1))).toBeUndefined();
    });

    it('should return undefined for System Program', () => {
        expect(resolveEd25519InstructionName(SYSTEM_PROGRAM_ID, HEADER)).toBeUndefined();
    });
});
