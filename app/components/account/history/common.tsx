import type { TokenTransferSourceData } from '@features/transaction-history';

export type MintDetails = {
    decimals: number;
    mint: string;
};

export function extractMintDetails(source: TokenTransferSourceData, mintMap: Map<string, MintDetails>) {
    for (const balance of [...source.preTokenBalances, ...source.postTokenBalances]) {
        const address = source.accountAddresses[balance.accountIndex];
        if (!address) continue;
        mintMap.set(address, {
            decimals: balance.tokenAmount.decimals,
            mint: balance.mint,
        });
    }
}
