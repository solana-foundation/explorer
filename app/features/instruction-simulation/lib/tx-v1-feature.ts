import type { SolanaRpc } from '@entities/cluster';
import { fetchFeatureActivationSlot } from '@entities/feature-gate/client';
import { address } from '@solana/kit';

/** The feature gate that activates transaction v1 on a cluster. */
export const ENABLE_TX_V1_FEATURE = address('txv1aq4pp281K9um3tnPgkfX8UqtFT6wcVW3hNezGLL');

/**
 * Reports whether transaction v1 is live on the cluster behind `rpc`.
 *
 * The gate answers `false` until its activation slot is filled in: an address with no account, a
 * System-owned account funded before the gate was staged, and a staged-but-inactive gate all read as
 * not activated, and all mean the cluster rejects v1 transactions. Local validators activate every
 * feature at genesis, so this is `true` from slot 0 there.
 */
export async function isTxV1Active(rpc: SolanaRpc): Promise<boolean> {
    return (await fetchFeatureActivationSlot(rpc, ENABLE_TX_V1_FEATURE)) !== null;
}
