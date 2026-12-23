import 'client-only';

import { isFeatureActiveAtSlot, isFeatureActiveNow, useFeatureActivationSlot } from '@entities/feature-gate/client';
import {
    hasV1SizeLimit,
    INCREASE_TX_V1_SIZE_LIMIT_FEATURE,
    type ParsedTransaction,
    transactionSizeLimit,
} from '@explorer/parsers/transaction';

/**
 * The size limit of `source` on the active cluster.
 * Undefined while `source` is undefined, and for v1 or v2 until the SIMD-0742 gate read succeeds.
 * With `txSlot`, the gate state at that slot applies. Without it, the current gate state applies.
 */
export function useTransactionSizeLimit(
    source: ParsedTransaction | Uint8Array | undefined,
    txSlot?: bigint,
): number | undefined {
    const isTxWithV1SizeLimit = source !== undefined && hasV1SizeLimit(source);
    // The legacy and v0 limit does not depend on the gate, so those transactions skip the read.
    const activationSlot = useFeatureActivationSlot(INCREASE_TX_V1_SIZE_LIMIT_FEATURE, {
        enabled: isTxWithV1SizeLimit,
    });

    if (source === undefined) return undefined;
    if (!isTxWithV1SizeLimit) return transactionSizeLimit(source, { isSimd0742Active: false });
    if (activationSlot === undefined) return undefined;
    const isSimd0742Active =
        txSlot === undefined ? isFeatureActiveNow(activationSlot) : isFeatureActiveAtSlot(activationSlot, txSlot);
    return transactionSizeLimit(source, { isSimd0742Active });
}
