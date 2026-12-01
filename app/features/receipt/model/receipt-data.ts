import { truncateAddress } from '@entities/address';
import type { TokenInfo } from '@entities/token-info';
import type { TransactionWithMeta } from '@entities/transaction-data';
import { lamportsToSolString } from '@utils/index';

import { Logger } from '@/app/shared/lib/logger';
import { type Cluster, clusterName } from '@/app/utils/cluster';
import { displayTimestampUtc } from '@/app/utils/date';

import type { FormattedReceipt } from '../types';
import { createSolTransferReceipt } from './sol-transfer';
import { createTokenTransferReceipt, type GetTokenInfo } from './token-transfer';
import { hasTransfers, isSolReceipt, isTokenReceipt, type Receipt } from './types';

/**
 * Shaping a receipt out of a transaction the caller already holds.
 *
 * Universal on purpose: the receipt page runs this in the browser against the transaction its provider
 * already fetched. Anything that resolves a cluster endpoint belongs in `create-receipt.ts` instead,
 * which is server-only - a bundler follows modules rather than the exports you name, so mixing the two
 * here would pull the server cluster probe into the client bundle.
 */
export type ReceiptUnavailabilityReason = 'inner-transfers' | 'mixed-mint' | 'no-transfers';

export type ReceiptResult =
    { kind: 'ok'; receipt: FormattedReceipt } | { kind: 'unavailable'; reason: ReceiptUnavailabilityReason };

export async function extractReceiptData({
    cluster,
    getTokenInfo,
    tx,
}: {
    cluster: Cluster;
    getTokenInfo: GetTokenInfo;
    tx: TransactionWithMeta;
}): Promise<ReceiptResult> {
    const tokenOutcome = await createTokenTransferReceipt(tx, mint => getParsedTokenInfo(mint, getTokenInfo));
    if (tokenOutcome.kind === 'ok') {
        return { kind: 'ok', receipt: formatReceiptData(tokenOutcome.receipt, cluster) };
    }
    if (tokenOutcome.kind === 'rejected') {
        return { kind: 'unavailable', reason: tokenOutcome.reason };
    }

    const solReceipt = createSolTransferReceipt(tx);
    if (solReceipt) {
        return { kind: 'ok', receipt: formatReceiptData(solReceipt, cluster) };
    }

    const hasInnerInstructions = (tx.meta?.innerInstructions?.length ?? 0) > 0;
    return { kind: 'unavailable', reason: hasInnerInstructions ? 'inner-transfers' : 'no-transfers' };
}

export function formatReceiptData(receipt: Receipt, cluster: Cluster): FormattedReceipt {
    const timestamp = receipt.date * 1000;
    const unit = isSolReceipt(receipt) ? 'SOL' : receipt.symbol || 'TOKEN';

    const transfers = hasTransfers(receipt)
        ? receipt.transfers.map(t => ({
              amount: {
                  formatted: isSolReceipt(receipt) ? lamportsToSolString(t.total, 9) : String(t.total),
                  raw: t.total,
                  unit,
              },
              receiver: { address: t.receiver, truncated: truncateAddress(t.receiver, 5) },
              sender: { address: t.sender, truncated: truncateAddress(t.sender, 5) },
          }))
        : undefined;

    const base = {
        date: {
            timestamp,
            utc: displayTimestampUtc(timestamp, true),
        },
        fee: {
            formatted: lamportsToSolString(receipt.fee, 9),
            raw: receipt.fee,
        },
        logoURI: isTokenReceipt(receipt) ? receipt.logoURI : undefined,
        memo: receipt.memo,
        network: clusterName(cluster),
        receiver: {
            address: receipt.receiver,
            truncated: truncateAddress(receipt.receiver, 5),
        },
        sender: {
            address: receipt.sender,
            truncated: truncateAddress(receipt.sender, 5),
        },
        total: {
            formatted: isSolReceipt(receipt) ? lamportsToSolString(receipt.total, 9) : String(receipt.total),
            raw: receipt.total,
            unit,
        },
        transfers,
    };
    if (isTokenReceipt(receipt)) {
        return { ...base, kind: 'token' as const, mint: receipt.mint, symbol: receipt.symbol };
    }
    return { ...base, kind: 'sol' as const };
}

async function getParsedTokenInfo(mint: string, getTokenInfo: GetTokenInfo): Promise<TokenInfo | undefined> {
    try {
        const tokenInfo = await getTokenInfo(mint);
        return tokenInfo;
    } catch (error) {
        Logger.error(error);
        return undefined;
    }
}
