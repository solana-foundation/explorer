import type { Address } from '@solana/kit';

import { SQUADS_V4_ADDRESS } from './program-ids.js';

// Copies of the Squads SDK discriminators, so callers detect these accounts without loading the SDK.
export const BATCH_DISCRIMINATOR = [156, 194, 70, 44, 22, 88, 137, 44];
const VAULT_TRANSACTION_DISCRIMINATOR = [168, 250, 162, 100, 81, 14, 162, 207];

export type SquadsAccountType = 'batch' | 'vaultTransaction';

export function detectSquadsAccountType(owner: Address, data: Uint8Array): SquadsAccountType | undefined {
    if (owner !== SQUADS_V4_ADDRESS) return undefined;
    // A byte past the end of short data reads as `undefined`, so short data matches no discriminator.
    const matches = (discriminator: number[]) => discriminator.every((byte, index) => byte === data[index]);
    if (matches(BATCH_DISCRIMINATOR)) return 'batch';
    if (matches(VAULT_TRANSACTION_DISCRIMINATOR)) return 'vaultTransaction';
    return undefined;
}
