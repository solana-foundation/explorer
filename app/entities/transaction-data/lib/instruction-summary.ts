import { isComputeBudgetProgramId } from '@explorer/parsers/programs/compute-budget';
import type { RawInstruction } from '@explorer/parsers/transaction';
import { toKitAddress, toLegacyPublicKey } from '@shared/lib/web3js-compat';
import { getBase58Encoder, type ReadonlyUint8Array } from '@solana/kit';
import type { ParsedInstruction, PartiallyDecodedInstruction, PublicKey } from '@solana/web3.js';
import type { Cluster } from '@utils/cluster';
import { camelToTitleCase } from '@utils/index';
import { programLabel } from '@utils/tx';
import { ParsedInfo } from '@validators/index';
import { is } from 'superstruct';

import type { TransactionWithMeta } from '../model/types';
import { resolveMemoInstructionName } from './memo-name';
import type { InstructionNames, InstructionSummary, NamedInstruction } from './types';

const BASE58_ENCODER = getBase58Encoder();

export const UNKNOWN_INSTRUCTION_NAME = 'Unknown Instruction';
export const UNKNOWN_PROGRAM_NAME = 'Unknown Program';

export function getInstructionSummaries(
    cluster: Cluster,
    source: TransactionWithMeta | readonly RawInstruction[],
): InstructionSummary[] {
    if ('transaction' in source) {
        return source.transaction.message.instructions
            .filter(ix => !isComputeBudgetProgramId(toKitAddress(ix.programId)))
            .map(ix => toSummary(resolveInstructionNames(cluster, ix)));
    }

    return source
        .filter(ix => !isComputeBudgetProgramId(ix.programAddress))
        .map(ix =>
            toSummary(
                resolveNamesFromData({ cluster, data: ix.data, programId: toLegacyPublicKey(ix.programAddress) }),
            ),
        );
}

// Discriminator lookup length. The longest any source reads today is 8 (Anchor); the IDL table's Codama
// path tops out at 4, since it resolves only a single constant int field at offset 0. Cap at 16 for
// headroom without retaining the full instruction payload.
// A ceiling, not a guarantee: the instruction data is what gets truncated below, so an IDL declaring a
// discriminator longer than 16 bytes can never match - the comparison requires the data to be at least as
// long as the discriminator.
const MAX_DISCRIMINATOR_BYTES = 16;

/**
 * The names one instruction resolves to from the transaction alone — no IDL fetch. Returns the raw
 * program + data lookup instead of a name whenever only a resolver can name the instruction.
 */
export function resolveInstructionNames(
    cluster: Cluster,
    ix: ParsedInstruction | PartiallyDecodedInstruction,
): InstructionNames {
    if (!('parsed' in ix)) {
        // A partially decoded instruction carries its data as base58, so encoding it yields the bytes.
        return resolveNamesFromData({ cluster, data: BASE58_ENCODER.encode(ix.data), programId: ix.programId });
    }

    const programName = programLabel(ix.programId.toBase58(), cluster);
    if (is(ix.parsed, ParsedInfo)) {
        return { name: camelToTitleCase(ix.parsed.type), programName };
    }
    // The RPC renders a memo as its bare text rather than a typed object, so it is matched by program id.
    // Same call as the NAME_SOURCES entry, so parsed and raw memos cannot be named differently.
    const memoName = resolveMemoInstructionName({ programId: ix.programId.toBase58() });
    if (memoName !== undefined) return { name: memoName, programName };
    // Parsed but neither a typed instruction nor a memo — no raw data for a discriminator lookup, so
    // nothing can name it and there is no lookup to hand on either.
    return { name: undefined, programName };
}

export function toNamedInstruction(
    cluster: Cluster,
    ix: ParsedInstruction | PartiallyDecodedInstruction | RawInstruction,
): NamedInstruction {
    if ('programAddress' in ix) {
        const programId = toLegacyPublicKey(ix.programAddress);
        return { ...resolveNamesFromData({ cluster, data: ix.data, programId }), data: ix.data, programId };
    }
    if ('parsed' in ix) return { ...resolveInstructionNames(cluster, ix), data: undefined, programId: ix.programId };

    const data = new Uint8Array(BASE58_ENCODER.encode(ix.data));
    return { ...resolveNamesFromData({ cluster, data, programId: ix.programId }), data, programId: ix.programId };
}

/**
 * The names a raw instruction resolves to from its program and data alone — no IDL fetch. The entry
 * point for callers holding decoded bytes (a compiled message, e.g. a simulation) rather than an
 * RPC-parsed instruction. Compiled bytes carry no `parsed.type` to read a name from.
 * @param cluster - The cluster the instruction runs on
 * @param programId - The instruction's program
 * @param data - The raw instruction data
 */
export function resolveNamesFromData({
    cluster,
    programId,
    data,
}: {
    cluster: Cluster;
    programId: PublicKey;
    data: ReadonlyUint8Array;
}): InstructionNames {
    // Every byte-level resolver is a NAME_SOURCES entry, so nothing is named here — the lookup always
    // goes out for a source to try. See InstructionNames.
    return {
        name: undefined,
        nameLookup: { data: data.slice(0, MAX_DISCRIMINATOR_BYTES), programId: programId.toBase58() },
        programName: programLabel(programId.toBase58(), cluster),
    };
}

function toSummary({ name, programName, nameLookup }: InstructionNames): InstructionSummary {
    return {
        name: name ?? UNKNOWN_INSTRUCTION_NAME,
        programName: programName ?? UNKNOWN_PROGRAM_NAME,
        ...(nameLookup ? { nameLookup } : {}),
    };
}
