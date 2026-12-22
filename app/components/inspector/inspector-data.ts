// TODO(fsd): relocate this module to the inspector's feature slice.
import {
    decodeTransactionMessage,
    fromMessageBytes,
    getV1ResourceLimits,
    isV1MessageBytes,
    isV2MessageBytes,
    parseTypedSignatures,
    SIGNATURE_SCHEME,
    toV1MessageBytes,
    type TypedSignature,
    type V1ResourceLimits,
    V2_TRANSACTION_VERSION,
} from '@explorer/parsers/transaction';
import type { Signature } from '@solana/kit';
import { type CompiledInnerInstruction, VersionedMessage } from '@solana/web3.js';

import { parseTransactionBytes } from '@/app/shared/lib/parse-transaction-bytes';

// TODO(fsd): revise this type against `RawTransaction` in `@entities/transaction-data` and kit's `Transaction`.
// Both name `rawMessage` as `messageBytes`, and the simulation feature repeats the `accountBalances` shape.
export type TransactionData = {
    /** web3.js view of `rawMessage` for the cards. Kit types replace it once the inspector drops web3.js. */
    message: VersionedMessage;
    /** The signed message bytes. A v2 message keeps byte 0x82. */
    rawMessage: Uint8Array;
    signatures?: readonly (TypedSignature | undefined)[] | undefined;
    accountBalances?:
        | {
              preBalances: number[];
              postBalances: number[];
          }
        | undefined;
    compiledInnerInstructions?: CompiledInnerInstruction[] | undefined;
};

export type SquadsProposalAccountData = {
    account: string;
};

export type InspectorData = TransactionData | SquadsProposalAccountData;

/**
 * Throws for bytes kit rejects. `rawMessage` is kit's re-encoding, so padded lengths and trailing bytes drop.
 */
export function decodeInspectorMessage(
    messageBytes: Uint8Array,
    signatures?: readonly (TypedSignature | undefined)[],
): TransactionData {
    const { messageBytes: rawMessage, version } = decodeTransactionMessage(messageBytes);
    return {
        // VersionedMessage.deserialize needs a version up to 1, and the 0x81 copy of a v2 message has the v1 layout.
        message: VersionedMessage.deserialize(
            version === V2_TRANSACTION_VERSION ? toV1MessageBytes(rawMessage) : rawMessage,
        ),
        rawMessage,
        ...(signatures ? { signatures } : undefined),
    };
}

/** URL strings to entries. Legacy, v0 and v1 strings stay unchecked, so the card shows a malformed one as Invalid. */
export function readUrlSignatures(
    signatures: readonly (string | undefined)[],
    messageBytes: Uint8Array,
): (TypedSignature | undefined)[] {
    if (isV2MessageBytes(messageBytes)) return parseTypedSignatures(signatures, V2_TRANSACTION_VERSION);
    return signatures.map(signature =>
        // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- the Signatures card checks the string
        signature === undefined ? undefined : { scheme: SIGNATURE_SCHEME.ed25519, signature: signature as Signature },
    );
}

/** Accepts a whole transaction or a bare message. */
export function decodeInspectorInput(bytes: Uint8Array): TransactionData {
    const { messageBytes, signatures } = parseTransactionBytes(bytes);
    return decodeInspectorMessage(messageBytes, signatures);
}

/** `limits` is `undefined` for legacy and v0. `cause` holds the error of an invalid v1 or v2 header or config. */
export function readV1ResourceLimits(
    messageBytes: Uint8Array,
): { limits: V1ResourceLimits | undefined } | { cause: unknown } {
    // SIMD-0759 gives v2 the v1 config.
    if (!isV1MessageBytes(messageBytes) && !isV2MessageBytes(messageBytes)) return { limits: undefined };
    try {
        return { limits: getV1ResourceLimits(fromMessageBytes(messageBytes)) };
    } catch (cause) {
        return { cause };
    }
}
