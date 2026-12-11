import { formatDecimal, pairTokenBalances, subtractDecimalStrings } from '@explorer/utils';

import type { RpcTokenBalance, TransactionProbeEnvelope } from '../rpc/types.js';

const SOL_DECIMALS = 9;

/** A balance that the transaction changed. `delta` is a signed UI amount. */
export type BalanceChange =
    | { asset: 'sol'; account: string; delta: string }
    | { asset: 'token'; account: string; owner?: string | undefined; mint: string; delta: string };

export function getBalanceChanges(
    meta: NonNullable<TransactionProbeEnvelope>['meta'],
    accountKeys: readonly string[],
): BalanceChange[] {
    const changes: BalanceChange[] = [];
    const postBalances = meta?.postBalances ?? [];
    (meta?.preBalances ?? []).forEach((preBalance, accountIndex) => {
        const account = accountKeys[accountIndex];
        const postBalance = postBalances[accountIndex];
        if (account === undefined || postBalance === undefined) return;
        const lamports = BigInt(postBalance) - BigInt(preBalance);
        if (lamports === 0n) return;
        changes.push({ account, asset: 'sol', delta: formatDecimal(lamports, SOL_DECIMALS) });
    });

    for (const { accountIndex, mint, owner, post, pre } of pairTokenBalances(
        meta?.preTokenBalances ?? [],
        meta?.postTokenBalances ?? [],
        withZeroAmount,
    )) {
        const account = accountKeys[accountIndex];
        const postAmount = post.uiTokenAmount.uiAmountString;
        const preAmount = pre.uiTokenAmount.uiAmountString;
        if (account === undefined || !postAmount || !preAmount) continue;

        const delta = subtractDecimalStrings(postAmount, preAmount);
        if (/^-?0(\.0+)?$/.test(delta)) continue;
        changes.push({ account, asset: 'token', delta, mint, owner });
    }
    return changes;
}

function withZeroAmount(balance: RpcTokenBalance): RpcTokenBalance {
    return { ...balance, uiTokenAmount: { uiAmountString: '0' } };
}
