import { formatDecimal, getLamportChangeExcludingFee, pairTokenBalances, splitAmountsByOwner } from '@explorer/utils';
import { lamports, lamportsToSol } from '@solana/kit';

import type { RpcTokenBalance, TransactionProbeEnvelope } from '../rpc/types.js';

export type BalanceChange =
    | { asset: 'sol'; account: string; delta: string }
    | { asset: 'token'; account: string; owner?: string | undefined; mint: string; delta: string };

export function getBalanceChanges(
    meta: NonNullable<TransactionProbeEnvelope>['meta'],
    accountKeys: readonly string[],
): BalanceChange[] {
    if (!meta) return [];
    // Inside the function because a module-level call makes `test:treeshakability` fail
    const solDecimals = lamportsToSol(lamports(0n)).decimals;
    const changes: BalanceChange[] = [];
    accountKeys.forEach((account, accountIndex) => {
        const lamportChange = getLamportChangeExcludingFee(meta, accountIndex);
        if (lamportChange === undefined || lamportChange === 0n) return;
        changes.push({ account, asset: 'sol', delta: formatDecimal(lamportChange, solDecimals) });
    });

    if (!meta.preTokenBalances || !meta.postTokenBalances) return changes;
    for (const { accountIndex, mint, post, postOwner, pre, preOwner } of pairTokenBalances(
        meta.preTokenBalances,
        meta.postTokenBalances,
        withZeroAmount,
    )) {
        const account = accountKeys[accountIndex];
        const postAmount = parseRawAmount(post);
        const preAmount = parseRawAmount(pre);
        const { decimals } = post.uiTokenAmount;
        if (account === undefined || postAmount === undefined || preAmount === undefined) continue;
        if (!isMintDecimals(decimals) || decimals !== pre.uiTokenAmount.decimals) continue;

        for (const change of splitAmountsByOwner({ postAmount, postOwner, preAmount, preOwner })) {
            const delta = change.postAmount - change.preAmount;
            if (delta === 0n) continue;
            changes.push({
                account,
                asset: 'token',
                delta: formatDecimal(delta, decimals),
                mint,
                owner: change.owner,
            });
        }
    }
    return changes;
}

const DIGITS = /^\d+$/;
// A mint stores its decimals as a u8
const MAX_MINT_DECIMALS = 255;

function parseRawAmount({ uiTokenAmount: { amount } }: RpcTokenBalance): bigint | undefined {
    return amount !== undefined && DIGITS.test(amount) ? BigInt(amount) : undefined;
}

function isMintDecimals(decimals: number | undefined): decimals is number {
    return decimals !== undefined && Number.isInteger(decimals) && decimals >= 0 && decimals <= MAX_MINT_DECIMALS;
}

function withZeroAmount(balance: RpcTokenBalance): RpcTokenBalance {
    return { ...balance, uiTokenAmount: { ...balance.uiTokenAmount, amount: '0' } };
}
