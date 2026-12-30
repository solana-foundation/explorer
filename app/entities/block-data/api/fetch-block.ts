import { getRpc } from '@entities/cluster/@x/block-data';
import {
    fromRpcTransaction,
    hasUnmatchedLookupTables,
    MAX_PARSED_TRANSACTION_VERSION,
    type ParsedTransaction,
} from '@explorer/parsers/transaction';
import type { MAX_SUPPORTED_TRANSACTION_VERSION, Slot, TransactionForFullBase64 } from '@solana/kit';
import { create } from 'superstruct';

import { Logger } from '@/app/shared/lib/logger';

import { BlockResponseSchema, BlockTransactionResponseSchema } from '../model/block-response-schema';
import type { BlockData, BlockTransaction, BlockTransactionEntry, BlockTransactionMeta } from '../model/types';

/**
 * Fetches the fields used by the block pages and parses each wire transaction.
 * A transaction that fails validation or parsing becomes an unavailable row at its index.
 */
/* eslint-disable unicorn/no-null -- null is part of the RPC contract. */
export async function fetchBlock(url: string, slot: number): Promise<BlockData | null> {
    const response = await getRpc(url)
        .getBlock(BigInt(slot) as Slot, {
            commitment: 'confirmed',
            encoding: 'base64',
            // kit 8.6.0 types maxSupportedTransactionVersion without v2, which the RPC accepts
            maxSupportedTransactionVersion: MAX_PARSED_TRANSACTION_VERSION as typeof MAX_SUPPORTED_TRANSACTION_VERSION,
            rewards: true,
            transactionDetails: 'full',
        })
        .send();

    if (response === null) return null;

    const block = create(response, BlockResponseSchema);

    return {
        blockTime: response.blockTime,
        blockhash: response.blockhash,
        parentSlot: response.parentSlot,
        previousBlockhash: response.previousBlockhash,
        rewards: response.rewards,
        transactions: response.transactions.map((rpcTransaction, index) =>
            adaptTransactionEntry({
                index,
                rpcTransaction,
                slot,
                transactionToValidate: block.transactions.at(index),
            }),
        ),
    };
}

function adaptTransactionEntry({
    rpcTransaction,
    transactionToValidate,
    index,
    slot,
}: {
    rpcTransaction: TransactionForFullBase64<1>;
    transactionToValidate: unknown;
    index: number;
    slot: number;
}): BlockTransactionEntry {
    try {
        const validated = create(transactionToValidate, BlockTransactionResponseSchema);
        return adaptTransaction({ costUnits: validated.meta?.costUnits, index, rpcTransaction });
    } catch (error) {
        Logger.error(error, { sentry: true, sentryExtras: { index, slot, version: rpcTransaction.version } });
        return { index, unavailable: true };
    }
}

function adaptTransaction({
    rpcTransaction,
    costUnits,
    index,
}: {
    rpcTransaction: TransactionForFullBase64<1>;
    costUnits: bigint | number | undefined;
    index: number;
}): BlockTransaction {
    const meta = adaptMeta(rpcTransaction.meta, costUnits);
    const parsedTransaction = fromRpcTransaction(rpcTransaction);
    assertAccountListMatchesMeta(parsedTransaction, meta);

    return { index, meta, parsedTransaction };
}

// Inner instruction program indexes point into this account list, so the list must match the meta.
function assertAccountListMatchesMeta(parsedTransaction: ParsedTransaction, meta: BlockTransactionMeta | null) {
    if (hasUnmatchedLookupTables(parsedTransaction)) {
        throw new Error('Loaded addresses do not match the lookup table slots of the message.');
    }

    const accountsCount = parsedTransaction.accounts.length;
    const outOfRangeIndex = meta?.innerInstructions
        ?.flatMap(inner => inner.instructions.map(instruction => instruction.programIdIndex))
        .find(programIdIndex => programIdIndex >= accountsCount);
    if (outOfRangeIndex !== undefined) {
        throw new Error(`Inner instruction program index ${outOfRangeIndex} is outside the ${accountsCount} accounts.`);
    }
}

function adaptMeta(
    meta: TransactionForFullBase64<1>['meta'],
    costUnits: bigint | number | undefined,
): BlockTransactionMeta | null {
    if (meta === null) return null;

    const { computeUnitsConsumed } = meta;
    return {
        ...(computeUnitsConsumed !== undefined && { computeUnitsConsumed }),
        costUnits: costUnits === undefined ? undefined : BigInt(costUnits),
        err: meta.err,
        fee: meta.fee,
        innerInstructions: meta.innerInstructions ?? undefined,
        logMessages: meta.logMessages,
    };
}
