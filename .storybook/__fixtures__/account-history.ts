import type { AccountHistory } from '@features/transaction-history/lib/types';
import type { CacheEntry } from '@providers/cache';
import { FetchStatus } from '@providers/cache';
import type { ConfirmedSignatureInfo } from '@solana/web3.js';

import { gen } from '@/app/__fixtures__/gen';

type SignatureOverrides = Partial<ConfirmedSignatureInfo>;

export function mockConfirmedSignatureInfo(overrides: SignatureOverrides = {}): ConfirmedSignatureInfo {
    return {
        blockTime: 1_716_000_000,
        confirmationStatus: 'finalized',
        err: null,
        memo: null,
        signature: gen.signature(overrides.slot ?? 0),
        slot: 312_456_789,
        ...overrides,
    };
}

type AccountHistoryOverrides = Partial<AccountHistory>;

export function mockAccountHistory(overrides: AccountHistoryOverrides = {}): CacheEntry<AccountHistory> {
    return {
        data: {
            failedTransactionSignatures: overrides.failedTransactionSignatures,
            fetched: overrides.fetched ?? [],
            filtered: overrides.filtered,
            foundOldest: overrides.foundOldest ?? true,
            tokenTransfersMap: overrides.tokenTransfersMap,
        },
        status: FetchStatus.Fetched,
    };
}
