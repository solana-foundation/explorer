'use client';

import { ErrorCard } from '@components/common/ErrorCard';
import { LoadingCard } from '@components/common/LoadingCard';
import { TokenInstructionType, Transfer, TransferChecked } from '@components/instruction/token/types';
import { formatTokenAmount } from '@entities/token-amount';
import { useTokenInfo } from '@entities/token-info';
import { collectTransferInstructions, type TransferCandidate } from '@entities/transfer-instruction';
import type { RpcParsedInstruction } from '@explorer/parsers/transaction';
import type { TokenTransferSourceData } from '@features/transaction-history';
import { getFailedSignatures } from '@features/transaction-history/lib/listed-signatures';
import {
    useEnableTransactionFetches,
    useFetchAccountHistory,
    useFetchUnfetchedTransactions,
    useRetryFailedTransactions,
} from '@features/transaction-history/model/use-fetch-account-history';
import { useAccountHistory } from '@providers/accounts';
import { getAmountMultiplier, useScaledUiAmountMultiplier } from '@providers/accounts/tokens';
import { FetchStatus } from '@providers/cache';
import { useCluster } from '@providers/cluster';
import { address as toAddress } from '@solana/kit';
import { Cluster } from '@utils/cluster';
import { ParsedInfo } from '@validators/index';
import React from 'react';
import { create } from 'superstruct';

import { Logger } from '@/app/shared/lib/logger';
import { isTokenProgramAddress } from '@/app/shared/model/token-program';

import { getTransactionRows } from '../HistoryCardComponents';
import { BaseTokenTransfersCard, type TokenTransferRowView } from './BaseTokenTransfersCard';
import { extractMintDetails, type MintDetails } from './common';

// A page of transactions must fit in the getTransaction budget of one rate limit window.
const PAGE_SIZE = 10;

type IndexedTransfer = {
    index: number;
    childIndex: number | undefined;
    transfer: Transfer | TransferChecked;
};

export function TokenTransfersCard({ address }: { address: string }) {
    const { cluster, genesisHash } = useCluster();
    const history = useAccountHistory(address);
    const fetchAccountHistory = useFetchAccountHistory(PAGE_SIZE);
    const fetchUnfetchedTransactions = useFetchUnfetchedTransactions();
    const retryFailedTransactions = useRetryFailedTransactions();
    useEnableTransactionFetches(toAddress(address));
    const refresh = () => fetchAccountHistory(toAddress(address), true);
    const loadMore = () => fetchAccountHistory(toAddress(address));
    const { isLoading: tokenInfoLoading, tokenInfo } = useTokenInfo({ cluster, genesisHash, mint: address });
    const scaledUiAmountMultiplier = useScaledUiAmountMultiplier(address);

    const transactionRows = React.useMemo(() => {
        if (history?.data?.fetched) {
            return getTransactionRows(history.data.fetched);
        }
        return [];
    }, [history]);

    const filtered = Boolean(history?.data?.filtered);
    React.useEffect(() => {
        if (history?.data && !filtered) {
            fetchUnfetchedTransactions(toAddress(address));
        } else {
            refresh();
        }
    }, [address, filtered]); // eslint-disable-line react-hooks/exhaustive-deps

    const rows = React.useMemo(() => {
        const detailedHistoryMap = history?.data?.tokenTransfersMap || new Map<string, TokenTransferSourceData>();
        const mintMap = new Map<string, MintDetails>();
        const allTransfers: TokenTransferRowView[] = [];

        transactionRows.forEach(({ signature, blockTime, err }) => {
            const source = detailedHistoryMap.get(signature);
            if (!source) return;

            // Extract mint information from token deltas
            // (used to filter out non-checked tokens transfers not belonging to this mint)
            extractMintDetails(source, mintMap);

            // Extract all transfers from transaction
            const transfers = collectTransferInstructions(source, isTokenProgramInstruction).flatMap(
                ({ instruction, topLevelIndex, innerIndex }): IndexedTransfer[] => {
                    const transfer = getTransfer(instruction, cluster, signature);
                    return transfer ? [{ childIndex: innerIndex, index: topLevelIndex, transfer }] : [];
                },
            );

            transfers.forEach(({ transfer, index, childIndex }) => {
                const details = getTransferMintDetails(transfer, mintMap);
                if (details?.mint !== address) return;

                // `undefined` while the token info loads: the card holds the symbol's place until it arrives.
                const units = tokenInfo?.symbol || (tokenInfoLoading ? undefined : 'Tokens');
                const multiplier = getAmountMultiplier(scaledUiAmountMultiplier);
                const amount = 'tokenAmount' in transfer ? transfer.tokenAmount.amount : transfer.amount;
                const rawAmount = { amount, decimals: details.decimals };

                allTransfers.push({
                    amount: formatTokenAmount({ ...rawAmount, multiplier }),
                    blockTime: blockTime || undefined,
                    destination: transfer.destination,
                    key: `${signature}:${index}:${childIndex ?? '-'}`,
                    rawAmount,
                    scaledUiAmountMultiplier,
                    signature,
                    source: transfer.source,
                    status: err ? 'failed' : 'success',
                    units,
                });
            });
        });

        return allTransfers;
    }, [history, transactionRows, tokenInfo, address, cluster, tokenInfoLoading, scaledUiAmountMultiplier]);

    if (!history) {
        return null;
    }

    if (history?.data === undefined) {
        if (history.status === FetchStatus.Fetching) {
            return <LoadingCard message="Loading token transfers" />;
        }

        return <ErrorCard retry={refresh} text="Failed to fetch token transfers" />;
    }

    const fetching = history.status === FetchStatus.Fetching;
    const failedCount = getFailedSignatures(history.data).length;

    if (fetching && rows.length === 0) {
        return <LoadingCard message="Loading token transfers" />;
    }

    return (
        <BaseTokenTransfersCard
            rows={rows}
            fetching={fetching}
            failed={history.status === FetchStatus.FetchFailed}
            foundOldest={history.data.foundOldest}
            onRefresh={refresh}
            onLoadMore={loadMore}
            failedCount={failedCount}
            transactionCount={transactionRows.length}
            onRetry={() => retryFailedTransactions(toAddress(address))}
        />
    );
}

function getTransferMintDetails(
    transfer: Transfer | TransferChecked,
    mintMap: Map<string, MintDetails>,
): MintDetails | undefined {
    if ('tokenAmount' in transfer) return { decimals: transfer.tokenAmount.decimals, mint: transfer.mint.toBase58() };
    return mintMap.get(transfer.source.toBase58()) ?? mintMap.get(transfer.destination.toBase58());
}

function isTokenProgramInstruction(instruction: TransferCandidate): instruction is RpcParsedInstruction {
    return 'parsed' in instruction && isTokenProgramAddress(instruction.programAddress);
}

function getTransfer(
    instruction: RpcParsedInstruction,
    cluster: Cluster,
    signature: string,
): Transfer | TransferChecked | undefined {
    try {
        const parsed = create(instruction.parsed, ParsedInfo);
        const type = create(parsed.type, TokenInstructionType);

        if (type === 'transferChecked') {
            return create(parsed.info, TransferChecked);
        } else if (type === 'transfer') {
            return create(parsed.info, Transfer);
        }
    } catch (error) {
        if (cluster === Cluster.Mainnet) {
            Logger.error(error, {
                signature,
            });
        }
    }
    return undefined;
}
