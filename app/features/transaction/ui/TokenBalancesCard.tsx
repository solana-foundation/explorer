'use client';

import ScaledUiAmountMultiplierTooltip from '@components/account/token-extensions/ScaledUiAmountMultiplierTooltip';
import { Address } from '@components/common/Address';
import { BalanceDelta } from '@components/common/BalanceDelta';
import { cn } from '@components/shared/utils';
import { formatTokenAmount, parseTokenBalance, toUiAmount, type TransactionTokenBalance } from '@entities/token-amount';
import { fetchTokenInfosFromApi, getChainId } from '@entities/token-info';
import { useTransactionDetails } from '@providers/transactions';
import { invariant } from '@shared/lib/invariant';
import { ParsedMessageAccount, PublicKey } from '@solana/web3.js';
import { Cluster } from '@utils/cluster';
import { SignatureProps } from '@utils/index';
import useSWRImmutable from 'swr/immutable';

import { getAmountMultiplier, useScaledUiAmountMultiplier } from '@/app/providers/accounts/tokens';
import { useCluster } from '@/app/providers/cluster';
import { DataListCard, DataListRow } from '@/app/shared/ui/DataListCard';
import { ROW_PADDING } from '@/app/shared/ui/spacing';

type TokenBalanceRow = {
    account: PublicKey;
    owner?: string;
    mint: string;
    preAmount: bigint;
    postAmount: bigint;
    decimals: number;
    accountIndex: number;
};

export function TokenBalancesCard({ signature }: SignatureProps) {
    const details = useTransactionDetails(signature);

    if (!details) {
        return null;
    }

    const transactionWithMeta = details.data?.transactionWithMeta;
    const preTokenBalances = transactionWithMeta?.meta?.preTokenBalances;
    const postTokenBalances = transactionWithMeta?.meta?.postTokenBalances;
    const accountKeys = transactionWithMeta?.transaction.message.accountKeys;

    if (!preTokenBalances || !postTokenBalances || !accountKeys) {
        return null;
    }

    const rows = generateTokenBalanceRows(
        preTokenBalances.map(parseTokenBalance),
        postTokenBalances.map(parseTokenBalance),
        accountKeys,
    );

    if (rows.length < 1) {
        return null;
    }

    return <TokenBalancesCardInner rows={rows} />;
}

export type TokenBalancesCardInnerProps = {
    rows: TokenBalanceRow[];
};

export function TokenBalancesCardInner({ rows }: TokenBalancesCardInnerProps) {
    const { cluster, genesisHash } = useCluster();
    const mintKey = rows.map(r => r.mint).join(',');

    const canResolveSymbols = Boolean(mintKey) && Boolean(getChainId(cluster, genesisHash));

    const { data: tokenSymbols } = useSWRImmutable(
        canResolveSymbols ? (['token-balance-symbols', mintKey, cluster, genesisHash] as const) : undefined,
        fetchTokenSymbols,
    );

    return (
        <DataListCard id="tokens" title="Tokens" className="mb-6">
            {rows.map((row, index) => (
                <TokenBalanceRow
                    index={index}
                    key={row.account.toBase58() + row.mint}
                    account={row.account}
                    owner={row.owner}
                    preAmount={row.preAmount}
                    postAmount={row.postAmount}
                    decimals={row.decimals}
                    mint={row.mint}
                    units={tokenSymbols?.get(row.mint) || 'tokens'}
                />
            ))}
        </DataListCard>
    );
}

type TokenSymbolsSwrKey = readonly ['token-balance-symbols', string, Cluster, string | undefined];

async function fetchTokenSymbols([, mintKey, cluster, genesisHash]: TokenSymbolsSwrKey): Promise<Map<string, string>> {
    const mints = mintKey.split(',');
    const tokens = await fetchTokenInfosFromApi({
        addresses: mints,
        cluster,
        genesisHash,
        includeOnChainFallback: true,
    });
    // fetchTokenInfosFromApi reports a failed request as undefined. Reading that as "no symbols" would cache
    // the fallback under an immutable key and pin it there for the session.
    if (!tokens) throw new Error(`Could not resolve token symbols for ${mints.length} mints`);
    return new Map(tokens.map(t => [t.address, t.symbol]));
}

function TokenBalanceRow({
    account,
    owner,
    preAmount,
    postAmount,
    decimals,
    mint,
    units,
    index,
}: {
    account: PublicKey;
    owner?: string;
    preAmount: bigint;
    postAmount: bigint;
    decimals: number;
    mint: string;
    units: string;
    index: number;
}) {
    const scaledUiAmountMultiplier = useScaledUiAmountMultiplier(mint);
    const multiplier = getAmountMultiplier(scaledUiAmountMultiplier);
    const scaledBalance = toUiAmount({ amount: postAmount, decimals, multiplier });
    const scaledDelta = scaledBalance.minus(toUiAmount({ amount: preAmount, decimals, multiplier }));
    const mintPubkey = new PublicKey(mint);
    const ownerPubkey = owner ? new PublicKey(owner) : undefined;

    return (
        <DataListRow>
            <div className={cn('flex min-h-9 items-start gap-3 text-sm', ROW_PADDING)}>
                <div className="shrink-0 text-outer-space-300">{index + 1}</div>
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    {ownerPubkey && (
                        <div className="flex items-center gap-3">
                            <span className="w-14 shrink-0 text-outer-space-300">Owner</span>
                            <Address pubkey={ownerPubkey} link />
                        </div>
                    )}
                    <div className="flex items-center gap-3">
                        <span className="w-14 shrink-0 text-outer-space-300">Addr</span>
                        <Address pubkey={account} link />
                    </div>
                    <div className="flex items-center gap-3">
                        <span className="w-14 shrink-0 text-outer-space-300">Token</span>
                        <Address pubkey={mintPubkey} link fetchTokenLabelInfo />
                    </div>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-0.5 whitespace-nowrap text-right">
                    <BalanceDelta delta={scaledDelta} />
                    <span>
                        {scaledBalance.toFixed()} {units}
                        <ScaledUiAmountMultiplierTooltip
                            rawAmount={formatTokenAmount({ amount: postAmount, decimals })}
                            scaledUiAmountMultiplier={scaledUiAmountMultiplier}
                        />
                    </span>
                </div>
            </div>
        </DataListRow>
    );
}

export function generateTokenBalanceRows(
    preTokenBalances: TransactionTokenBalance[],
    postTokenBalances: TransactionTokenBalance[],
    accounts: ParsedMessageAccount[],
): TokenBalanceRow[] {
    const preBalanceMap = new Map<number, TransactionTokenBalance>();
    const postBalanceMap = new Map<number, TransactionTokenBalance>();

    preTokenBalances.forEach(balance => preBalanceMap.set(balance.accountIndex, balance));
    postTokenBalances.forEach(balance => postBalanceMap.set(balance.accountIndex, balance));

    // Check if any pre token balances do not have corresponding
    // post token balances. If not, insert a post balance of zero
    // so that the delta is displayed properly
    for (const [index, preBalance] of preBalanceMap) {
        if (!postBalanceMap.has(index)) {
            postBalanceMap.set(index, {
                accountIndex: index,
                mint: preBalance.mint,
                owner: undefined,
                tokenAmount: { amount: 0n, decimals: preBalance.tokenAmount.decimals },
            });
        }
    }

    const rows: TokenBalanceRow[] = [];

    for (const { tokenAmount, accountIndex, mint, owner } of postBalanceMap.values()) {
        const preBalance = preBalanceMap.get(accountIndex);
        const account = accounts.at(accountIndex)?.pubkey;
        invariant(account, `account index ${accountIndex} out of range`);

        const { amount: postAmount, decimals } = tokenAmount;

        // case where mint changes
        if (preBalance && preBalance.mint !== mint) {
            rows.push({
                account,
                accountIndex,
                decimals: preBalance.tokenAmount.decimals,
                mint: preBalance.mint,
                owner,
                postAmount: 0n,
                preAmount: preBalance.tokenAmount.amount,
            });

            rows.push({ account, accountIndex, decimals, mint, owner, postAmount, preAmount: 0n });
            continue;
        }

        rows.push({
            account,
            accountIndex,
            decimals,
            mint,
            owner,
            postAmount,
            preAmount: preBalance?.tokenAmount.amount ?? 0n,
        });
    }

    return rows.sort((a, b) => a.accountIndex - b.accountIndex);
}
