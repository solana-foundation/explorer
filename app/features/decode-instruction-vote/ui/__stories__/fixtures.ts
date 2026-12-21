import { gen } from '@__fixtures__/gen';
import { type ParsedInstruction, VoteProgram } from '@solana/web3.js';

export const BASE_SLOT = Number(gen.slot(0));

// Real testnet addresses/hashes so fixtures look authentic and stay pixel-stable.
export const VOTE_ACCOUNT_ADDRESS = 'FMYmiwty1hMicTqzLqp4USvrjtqhsPhocquaUYMZsbPo';
export const VOTE_AUTHORITY_ADDRESS = 'Bdjmn2pTy6q7xZ5cHsCxZSCjdW2tUU86ZzwgjU9qsYKQ';
export const CLOCK_SYSVAR_ADDRESS = 'SysvarC1ock11111111111111111111111111111111';
export const SLOT_HASHES_SYSVAR_ADDRESS = 'SysvarS1otHashes111111111111111111111111111';
export const RENT_SYSVAR_ADDRESS = 'SysvarRent111111111111111111111111111111111';
export const HASH = 'EGmiq6yYZJyZHpUcXc7yFXG4SQB6oPCxYS8L2Hxb1tNe';
export const TIMESTAMP = 1781015375;

export function voteParsedInstruction(parsed: { info: object; type: string }): ParsedInstruction {
    return {
        parsed,
        program: 'vote',
        programId: VoteProgram.programId,
    };
}
