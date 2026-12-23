// TODO(fsd): relocate this module to the inspector's feature slice.
import {
    decodeCompiledMessage,
    fromMessageBytes,
    getV1ResourceLimits,
    isV1MessageBytes,
    type V1ResourceLimits,
} from '@explorer/parsers/transaction';
import { getCompiledTransactionMessageEncoder } from '@solana/kit';
import { type CompiledInnerInstruction, VersionedMessage } from '@solana/web3.js';

import { parseTransactionBytes } from '@/app/shared/lib/parse-transaction-bytes';

const MESSAGE_ENCODER = getCompiledTransactionMessageEncoder();

// TODO(fsd): revise this type against `RawTransaction` in `@entities/transaction-data` and kit's `Transaction`.
// Both name `rawMessage` as `messageBytes`, and the simulation feature repeats the `accountBalances` shape.
export type TransactionData = {
    /** web3.js view of `rawMessage` for the cards. Kit types replace it once the inspector drops web3.js. */
    message: VersionedMessage;
    rawMessage: Uint8Array;
    signatures?: readonly (string | undefined)[] | undefined;
    accountBalances?:
        | {
              preBalances: number[];
              postBalances: number[];
          }
        | undefined;
    compiledInnerInstructions?: CompiledInnerInstruction[] | undefined;
    /** The slot that confirmed the transaction. Absent for a message that has not landed. */
    slot?: bigint | undefined;
};

export type SquadsProposalAccountData = {
    account: string;
};

export type InspectorData = TransactionData | SquadsProposalAccountData;

/**
 * Throws for bytes kit rejects. `rawMessage` is kit's re-encoding, so padded lengths and trailing bytes drop.
 * Every kit decode of `rawMessage` reads bytes kit wrote.
 */
export function decodeInspectorMessage(
    messageBytes: Uint8Array,
    signatures?: readonly (string | undefined)[],
): TransactionData {
    const rawMessage = new Uint8Array(MESSAGE_ENCODER.encode(decodeCompiledMessage(messageBytes)));
    return {
        message: VersionedMessage.deserialize(rawMessage),
        rawMessage,
        ...(signatures ? { signatures } : undefined),
    };
}

/** Accepts a whole transaction or a bare message. */
export function decodeInspectorInput(bytes: Uint8Array): TransactionData {
    const { messageBytes, signatures } = parseTransactionBytes(bytes);
    return decodeInspectorMessage(messageBytes, signatures);
}

/** `limits` is `undefined` for legacy and v0. `cause` holds the error of an invalid v1 header or config. */
export function readV1ResourceLimits(
    messageBytes: Uint8Array,
): { limits: V1ResourceLimits | undefined } | { cause: unknown } {
    if (!isV1MessageBytes(messageBytes)) return { limits: undefined };
    try {
        return { limits: getV1ResourceLimits(fromMessageBytes(messageBytes)) };
    } catch (cause) {
        return { cause };
    }
}
