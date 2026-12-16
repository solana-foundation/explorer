import { IX_TITLES, TokenInstructionType } from '@components/instruction/token/types';
import { getOwn } from '@shared/lib/object';
import type { ConfirmedSignatureInfo, ParsedInstruction, PartiallyDecodedInstruction } from '@solana/web3.js';
import { ParsedInfo } from '@validators/index';
import { create } from 'superstruct';

import { Logger } from '@/app/shared/lib/logger';

export type InstructionType = {
    name: string;
    innerInstructions: (ParsedInstruction | PartiallyDecodedInstruction)[];
};

export function getTokenProgramInstructionName(ix: ParsedInstruction, signatureInfo: ConfirmedSignatureInfo): string {
    try {
        const parsed = create(ix.parsed, ParsedInfo);
        const { type: rawType } = parsed;
        const type = create(rawType, TokenInstructionType);
        return getOwn(IX_TITLES, type);
    } catch (err) {
        Logger.error(err, { signature: signatureInfo.signature });
        return 'Unknown';
    }
}
