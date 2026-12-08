import { gen } from '@__fixtures__/gen';

import type { TokenTransferRowView } from '../BaseTokenTransfersCard';

// Seeded so story snapshots stay pixel-stable.
export function transferRow(seed: number, overrides: Partial<TokenTransferRowView> = {}): TokenTransferRowView {
    return {
        amount: '1,250',
        blockTime: 1_718_000_000 + seed * 60,
        destination: gen.publicKey(seed * 2 + 1),
        key: `transfer-${seed}`,
        rawAmount: { amount: 1_250_000_000n, decimals: 6 },
        scaledUiAmountMultiplier: { multiplier: undefined, status: 'known' },
        signature: gen.signature(seed),
        source: gen.publicKey(seed * 2),
        status: 'success',
        units: 'USDC',
        ...overrides,
    };
}

export const TRANSFER_ROWS: TokenTransferRowView[] = [
    transferRow(1),
    transferRow(2, { amount: '0.01', rawAmount: { amount: 10_000n, decimals: 6 }, status: 'failed' }),
    transferRow(3, { blockTime: undefined }),
    transferRow(4, { amount: '98,765,432.123456', rawAmount: { amount: 98_765_432_123_456n, decimals: 6 } }),
];
