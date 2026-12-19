import { getTransactionIndexKey } from '@explorer/parsers/transaction';
import { PublicKey, type TransactionInstruction } from '@solana/web3.js';

import { Logger } from '@/app/shared/lib/logger';

import type { RawTransaction } from '../model/types';
import { resolveInnerInstructions } from './resolve-inner-instructions';

/**
 * The inner instructions of a raw transaction in web3.js form, keyed by the index of the top-level instruction that
 * invoked them, or `undefined` when they cannot be resolved.
 * An inner instruction with an out-of-range account index stays `undefined`, so positions match the RPC list.
 */
export function readRawInnerInstructions(
    raw: RawTransaction,
): Map<number, (TransactionInstruction | undefined)[]> | undefined {
    const innerInstructions = raw.meta?.innerInstructions;
    if (!innerInstructions) return new Map();

    const loaded = raw.meta?.loadedAddresses;
    const accountKeysFromLookups = loaded && {
        readonly: loaded.readonly.map(address => new PublicKey(address)),
        writable: loaded.writable.map(address => new PublicKey(address)),
    };
    try {
        const accountKeys = raw.message.getAccountKeys(accountKeysFromLookups && { accountKeysFromLookups });
        return resolveInnerInstructions(innerInstructions, accountKeys, raw.message);
    } catch (error) {
        Logger.error(
            new Error('Could not resolve the raw transaction inner instructions', { cause: error }),
            browserReport(raw),
        );
        return undefined;
    }
}

function browserReport(raw: RawTransaction) {
    return {
        sentry: 'always',
        sentryExtras: {
            signature: getTransactionIndexKey(raw.parsedTransaction),
            version: raw.parsedTransaction.version,
        },
    } as const;
}
