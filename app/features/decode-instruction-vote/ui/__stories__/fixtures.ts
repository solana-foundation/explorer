import { gen } from '@__fixtures__/gen';
import { VOTE_PROGRAM_ADDRESS } from '@explorer/parsers/programs/vote';
import type { ParsedInstruction } from '@solana/web3.js';

import { toLegacyPublicKey } from '@/app/shared/lib/web3js-compat';

// Vanity prefixes mark these accounts as story-only.
export const VOTE_ACCOUNT_ADDRESS = gen.vanityAddress('VoteAccount');
export const VOTE_AUTHORITY_ADDRESS = gen.vanityAddress('VoteAuthority');

export function voteParsedInstruction(parsed: { info: object; type: string }): ParsedInstruction {
    return {
        parsed,
        program: 'vote',
        programId: toLegacyPublicKey(VOTE_PROGRAM_ADDRESS),
    };
}
