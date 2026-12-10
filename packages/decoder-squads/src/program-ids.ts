import { type Address, address } from '@solana/kit';

import type { SquadsVersion } from './vault-check.js';

/** Squads v3: https://github.com/Squads-Protocol/squads-mpl */
export const SQUADS_V3_ADDRESS = address('SMPLecH534NA9acpos4G6x7uf3LWbCAwZQE9e8ZekMu');

/** Squads v4: https://github.com/Squads-Protocol/v4 */
export const SQUADS_V4_ADDRESS = address('SQDS4ep65T869zMMBKyuUq6aD6EgTu8psMjkvj52pCf');

export const SQUADS_PROGRAM_ADDRESS: Record<SquadsVersion, Address> = {
    v3: SQUADS_V3_ADDRESS,
    v4: SQUADS_V4_ADDRESS,
};
