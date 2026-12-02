import { type ReadonlyUint8Array } from '@solana/kit';

import { EMIT_EVENT_DISCRIMINATOR, GENESIS_INSTRUCTION_NAMES } from './instruction-names';
import { GENESIS_PROGRAM_ADDRESS } from './program-ids';

const NAMES = new Map(GENESIS_INSTRUCTION_NAMES.map((name, discriminator) => [discriminator, name]));

/** The IDL name for a Genesis instruction discriminator, or `undefined` for a byte the vendored IDL does not know. */
export function getGenesisInstructionName(discriminator: number): string | undefined {
    return discriminator === EMIT_EVENT_DISCRIMINATOR ? 'EmitEvent' : NAMES.get(discriminator);
}

/**
 * Name-only resolver for the NAME_SOURCES chain: the IDL name of a Genesis instruction from its program id and
 * leading byte, or `undefined` when it is not a Genesis instruction or the byte is unknown. Never throws, so it
 * composes with the other resolvers.
 */
export function resolveGenesisInstructionName(programId: string, data: ReadonlyUint8Array): string | undefined {
    if (programId !== GENESIS_PROGRAM_ADDRESS || data.length === 0) return undefined;
    return getGenesisInstructionName(data[0]);
}

export { GENESIS_PROGRAM_ADDRESS };
