import {
    formatDecimal,
    getLamportChangeExcludingFee,
    pairTokenBalances,
    subtractDecimalStrings,
} from '@explorer/utils';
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

    for (const { accountIndex, mint, owner, post, pre } of pairTokenBalances(
        meta.preTokenBalances ?? [],
        meta.postTokenBalances ?? [],
        withZeroAmount,
    )) {
        const account = accountKeys[accountIndex];
        const postAmount = post.uiTokenAmount.uiAmountString;
        const preAmount = pre.uiTokenAmount.uiAmountString;
        if (account === undefined || !postAmount || !preAmount) continue;
        if (!PLAIN_DECIMAL.test(postAmount) || !PLAIN_DECIMAL.test(preAmount)) continue;

        const delta = subtractDecimalStrings(postAmount, preAmount);
        if (delta === '0') continue;
        changes.push({ account, asset: 'token', delta, mint, owner: owner ?? pre.owner });
    }
    return changes;
}

const PLAIN_DECIMAL = /^\d+(\.\d+)?$/;

function withZeroAmount(balance: RpcTokenBalance): RpcTokenBalance {
    return { ...balance, uiTokenAmount: { uiAmountString: '0' } };
}
