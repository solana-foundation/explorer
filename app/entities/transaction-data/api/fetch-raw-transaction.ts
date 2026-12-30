import { getRpc } from '@entities/cluster/@x/transaction-data';
import {
    decodeWireTransaction,
    fromRpcTransaction,
    MAX_PARSED_TRANSACTION_VERSION,
    toTransactionIndexKey,
    toV1MessageBytes,
} from '@explorer/parsers/transaction';
import type { MAX_SUPPORTED_TRANSACTION_VERSION } from '@solana/kit';
import { type DecompileArgs, type Finality, PublicKey, TransactionMessage, VersionedMessage } from '@solana/web3.js';

import { fromBase64 } from '@/app/shared/lib/bytes';
import { Logger } from '@/app/shared/lib/logger';

import type { RawTransaction } from '../model/types';

/**
 * Fetches the raw bytes of a transaction and parses them.
 *
 * `base64` encoding rather than `json` so the bytes are the ones the network holds: they are what
 * the download button writes.
 */
export async function fetchRawTransaction(
    url: string,
    signature: string,
    { abortSignal, commitment = 'confirmed' }: { abortSignal?: AbortSignal; commitment?: Finality | undefined } = {},
): Promise<RawTransaction | null> {
    const response = await getRpc(url)
        .getTransaction(toTransactionIndexKey(signature), {
            commitment,
            encoding: 'base64',
            // kit 8.6.0 types maxSupportedTransactionVersion without v2, which the RPC accepts
            maxSupportedTransactionVersion: MAX_PARSED_TRANSACTION_VERSION as typeof MAX_SUPPORTED_TRANSACTION_VERSION,
        })
        .send({ ...(abortSignal !== undefined && { abortSignal }) });

    if (response === null) {
        // The cache providers distinguish "fetched, not found" from "not fetched yet" by null vs undefined.
        // eslint-disable-next-line unicorn/no-null
        return null;
    }

    const wireBytes = fromBase64(response.transaction[0]);
    const { messageBytes, version } = decodeWireTransaction(wireBytes);
    const meta = response.meta;
    const parsedTransaction = fromRpcTransaction(response);

    const base = {
        blockTime: response.blockTime === null ? undefined : Number(response.blockTime),
        messageBytes,
        meta: meta
            ? {
                  innerInstructions:
                      meta.innerInstructions?.map(({ index, instructions }) => ({
                          index,
                          instructions: instructions.map(({ accounts, data, programIdIndex }) => ({
                              accounts: [...accounts],
                              data,
                              programIdIndex,
                          })),
                      })) ?? undefined,
                  loadedAddresses: meta.loadedAddresses && {
                      readonly: [...meta.loadedAddresses.readonly],
                      writable: [...meta.loadedAddresses.writable],
                  },
                  postBalances: meta.postBalances.map(Number),
                  preBalances: meta.preBalances.map(Number),
              }
            : undefined,
        parsedTransaction,
        serializedSize: wireBytes.length,
        slot: Number(response.slot),
    };

    try {
        // web3.js reads versions up to 1, and a v2 message has the v1 layout.
        const web3MessageBytes = version === 2 ? toV1MessageBytes(messageBytes) : messageBytes;
        return { ...base, ...decodeWithWeb3(web3MessageBytes, meta?.loadedAddresses) };
    } catch (error) {
        // kit and the transaction parser accepted these bytes, so a throw here means web3.js disagrees with them
        Logger.error(new Error('web3.js could not decode the transaction message', { cause: error }), {
            sentry: 'always',
            sentryExtras: { signature },
        });
        throw error;
    }
}

type RpcLoadedAddresses = Readonly<{ readonly: readonly string[]; writable: readonly string[] }>;

function decodeWithWeb3(
    messageBytes: Uint8Array,
    loadedAddresses: RpcLoadedAddresses | undefined,
): { message: VersionedMessage; transaction: TransactionMessage } {
    const message = VersionedMessage.deserialize(messageBytes);
    const accountKeysFromLookups = loadedAddresses && {
        readonly: loadedAddresses.readonly.map(address => new PublicKey(address)),
        writable: loadedAddresses.writable.map(address => new PublicKey(address)),
    };
    const decompileArgs: DecompileArgs | undefined = accountKeysFromLookups && { accountKeysFromLookups };

    return { message, transaction: TransactionMessage.decompile(message, decompileArgs) };
}
