import type { SolanaRpc } from '@entities/cluster/@x/transaction-data';
import {
    type CompiledMessage,
    decodeTransactionMessage,
    fromMessageBytes,
    type ParsedTransaction,
    type RawInstruction,
    readAddressTableLookups,
} from '@explorer/parsers/transaction';

import { fetchLoadedAddresses } from './fetch-loaded-addresses';

export type ParsedMessage = { compiled: CompiledMessage; transaction: ParsedTransaction<RawInstruction> };

/**
 * Decodes message bytes and loads the addresses a v0 message reads from its lookup tables, so every account is known.
 * Ignores bytes past the end of the message.
 * Throws when the bytes do not decode, the header or an account index is invalid, or a lookup table cannot load.
 */
export async function parseMessageWithLookupTables(rpc: SolanaRpc, messageBytes: Uint8Array): Promise<ParsedMessage> {
    const { compiledMessage: compiled, messageBytes: canonicalBytes } = decodeTransactionMessage(messageBytes);
    const loadedAddresses = await fetchLoadedAddresses(rpc, readAddressTableLookups(compiled));

    // fromMessageBytes needs canonical message bytes, so it parses the re-encoded bytes, not the input.
    return { compiled, transaction: fromMessageBytes(canonicalBytes, { loadedAddresses }) };
}
