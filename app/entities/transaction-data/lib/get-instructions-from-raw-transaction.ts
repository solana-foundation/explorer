import type { KitInstruction } from '@explorer/parsers';
import { toKitInstruction } from '@explorer/parsers/compat';
import type { RawInstruction } from '@explorer/parsers/transaction';
import { AccountRole } from '@solana/kit';
import { PublicKey } from '@solana/web3.js';

import { bridgeV1MessageBytes } from '@/app/shared/lib/v1-message-bridge';

import type { RawTransaction } from '../model/types';
import { resolveInnerInstructions } from './resolve-inner-instructions';

/**
 * The top-level instructions of a raw transaction with every account and the full data, for every message version.
 */
export function getInstructionsFromRawTransaction(raw: RawTransaction): KitInstruction[] {
    return raw.parsedTransaction.instructions.map(toKitInstructionFromRaw);
}

/**
 * The inner instructions of a raw transaction, keyed by the index of the top-level instruction that invoked them.
 * An inner instruction with an out-of-range account index stays `undefined`, so positions match the RPC list.
 */
export function getInnerInstructionsFromRawTransaction(
    raw: RawTransaction,
): Map<number, (KitInstruction | undefined)[]> {
    const innerInstructions = raw.meta?.innerInstructions;
    if (!innerInstructions) return new Map();

    const message = raw.version === 1 ? bridgeV1MessageBytes(raw.messageBytes).message : raw.message;
    const loaded = raw.meta?.loadedAddresses;
    const accountKeysFromLookups = loaded && {
        readonly: loaded.readonly.map(address => new PublicKey(address)),
        writable: loaded.writable.map(address => new PublicKey(address)),
    };
    const accountKeys = message.getAccountKeys(accountKeysFromLookups && { accountKeysFromLookups });

    const byParentIndex = resolveInnerInstructions(innerInstructions, accountKeys, message);
    return new Map(
        [...byParentIndex].map(([index, instructions]) => [index, instructions.map(ix => ix && toKitInstruction(ix))]),
    );
}

function toKitInstructionFromRaw({ accounts, data, programAddress }: RawInstruction): KitInstruction {
    return {
        accounts: accounts.map(({ address, signer, writable }) => ({ address, role: toAccountRole(signer, writable) })),
        data,
        programAddress,
    };
}

function toAccountRole(isSigner: boolean, isWritable: boolean): AccountRole {
    if (isSigner) return isWritable ? AccountRole.WRITABLE_SIGNER : AccountRole.READONLY_SIGNER;
    return isWritable ? AccountRole.WRITABLE : AccountRole.READONLY;
}
