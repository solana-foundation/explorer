export enum TokenMarketDataStatus {
    Success,
    FetchFailed,
    Loading,
    RateLimited,
}

export interface TokenMarketStats {
    price: number;
    priceChange24h?: number | undefined;
    marketCap?: number | undefined;
    volume24h?: number | undefined;
    marketCapRank?: number | undefined;
    lastUpdated?: Date | undefined;
}

// Discriminated union so `stats` exists only on Success - other statuses cannot carry stats.
export type TokenMarketDataResult =
    | { status: TokenMarketDataStatus.Success; stats: TokenMarketStats }
    | {
          status: TokenMarketDataStatus.Loading | TokenMarketDataStatus.FetchFailed | TokenMarketDataStatus.RateLimited;
          stats?: never;
      };
