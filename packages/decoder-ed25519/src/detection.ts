import type { ReadonlyUint8Array } from '@solana/kit';

import { ED25519_PROGRAM_ADDRESS } from './program-ids';

export const ED25519_INSTRUCTION_NAME = 'Verify Signature';

const HEADER_SIZE = 2;

export const hasEd25519Header = (data: ReadonlyUint8Array): boolean => data.byteLength >= HEADER_SIZE;

export const resolveEd25519InstructionName = (programId: string, data: ReadonlyUint8Array): string | undefined => {
    if (programId !== ED25519_PROGRAM_ADDRESS || !hasEd25519Header(data)) return undefined;
    return ED25519_INSTRUCTION_NAME;
};

export { ED25519_PROGRAM_ADDRESS };
