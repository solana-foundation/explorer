import type { Address } from '@solana/kit';
import { SYSTEM_PROGRAM_ADDRESS } from '@solana-program/system';
import { ASSOCIATED_TOKEN_PROGRAM_ADDRESS } from '@solana-program/token';

import { isTokenProgramAddress } from '@/app/shared/model/token-program';

import type {
    SolTransferInstruction,
    TokenTransferInstruction,
    TransactionInstructionSource,
    TransferCandidate,
} from './types';

// Programs whose top-level invocation may CPI a System.transfer as rent funding for an
// account they create. Such inner transfers are bookkeeping, not user-intended payments.
const RENT_FUNDING_PROGRAMS: Address[] = [ASSOCIATED_TOKEN_PROGRAM_ADDRESS];

export function isRentFundingProgram(programAddress: Address): boolean {
    return RENT_FUNDING_PROGRAMS.includes(programAddress);
}

export type LocatedInstruction<T> = {
    instruction: T;
    // Position of the parent instruction in `TransactionInstructionSource.instructions`.
    topLevelIndex: number;
    // Position within the parent's inner-instructions group. Undefined when the match
    // is the top-level instruction itself.
    innerIndex?: number;
};

// Walks top-level instructions in order; for each, also applies the predicate to
// inner instructions attached at that index. Same recognition logic, two layers.
// Each match carries `topLevelIndex` (and `innerIndex` if the match came from an
// inner instruction) so downstream loggers can pinpoint the original tx position.
export function collectTransferInstructions<T extends TransferCandidate>(
    { instructions, innerInstructions }: TransactionInstructionSource,
    isMatch: (ix: TransferCandidate) => ix is T,
): LocatedInstruction<T>[] {
    const innerByIndex = new Map<number, readonly TransferCandidate[]>();
    for (const inner of innerInstructions) {
        innerByIndex.set(inner.index, inner.instructions);
    }
    const result: LocatedInstruction<T>[] = [];
    instructions.forEach((instruction, topLevelIndex) => {
        if (isMatch(instruction)) result.push({ instruction, topLevelIndex });
        const inners = innerByIndex.get(topLevelIndex) ?? [];
        inners.forEach((inner, innerIndex) => {
            if (isMatch(inner)) result.push({ innerIndex, instruction: inner, topLevelIndex });
        });
    });
    return result;
}

const TOKEN_TRANSFER_TYPES: ReadonlySet<string> = new Set(['transfer', 'transferChecked', 'transfer2']);

const SOL_TRANSFER_TYPES: ReadonlySet<string> = new Set(['transfer', 'transferWithSeed']);

export function isTokenTransferInstruction(instruction: TransferCandidate): instruction is TokenTransferInstruction {
    return isTokenProgramAddress(instruction.programAddress) && hasParsedType(instruction, TOKEN_TRANSFER_TYPES);
}

export function isSolTransferInstruction(instruction: TransferCandidate): instruction is SolTransferInstruction {
    return instruction.programAddress === SYSTEM_PROGRAM_ADDRESS && hasParsedType(instruction, SOL_TRANSFER_TYPES);
}

function hasParsedType(instruction: TransferCandidate, types: ReadonlySet<string>): boolean {
    if (!('parsed' in instruction)) return false;
    const { parsed } = instruction;
    return (
        typeof parsed === 'object' &&
        parsed !== null &&
        'type' in parsed &&
        typeof parsed.type === 'string' &&
        types.has(parsed.type)
    );
}
