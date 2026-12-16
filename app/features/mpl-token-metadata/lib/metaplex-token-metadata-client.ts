import type { InstructionParser } from '@entities/instruction-parser';
import { MPL_TOKEN_METADATA_PROGRAM_ADDRESS } from '@explorer/decoder-mpl-token-metadata/program-ids';

import { type MetaplexInstructionType, parseMetaplexTokenMetadataInstruction } from './metaplex-token-metadata-parser';

/**
 * Canonical shape for a parsed MPL Token Metadata instruction. RPC doesn't
 * parse this program, so the slice only implements `fromTransaction`, which
 * both surfaces call.
 */
export type MetaplexTokenMetadataParsed = { type: MetaplexInstructionType; info: Record<string, unknown> };

export const metaplexTokenMetadataInstructionParser: InstructionParser<MetaplexTokenMetadataParsed> = {
    fromTransaction: parseMetaplexTokenMetadataInstruction,
    programId: MPL_TOKEN_METADATA_PROGRAM_ADDRESS,
    programLabel: 'mpl-token-metadata',
};
