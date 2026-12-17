// Ported from the solana-mcp-official fork (feat/account-resolver); instruction entries come from
// the decode cascade so the payload builder stays a pure context→wire-shape mapping.
import type {
    TransactionInstructionEntry,
    TransactionPayloadContext,
    TransactionPayloadEntityBase,
    TransactionPayloadOutput,
    TransactionResourceLimits,
    TransactionResourceLimitsEntry,
    TransactionVersionEntity,
} from './types.js';

export function buildTransactionPayload(
    context: TransactionPayloadContext,
    instructions: TransactionInstructionEntry[],
): TransactionPayloadOutput {
    const safeSignerCount = Math.max(0, context.numRequiredSignatures);
    const signers = context.accountKeys.slice(0, safeSignerCount);

    const head = {
        accounts: context.resolvedAccounts,
        block_time: context.blockTime,
        compute_units_consumed: context.computeUnitsConsumed,
        confirmation_status: context.confirmationStatus,
        confirmations: context.confirmations,
        fee_lamports: context.feeLamports,
        instructions,
        kind: 'transaction' as const,
        log_messages: context.logMessages,
        recent_blockhash: context.recentBlockhash,
    };
    const tail = { signature: context.signature, signers, slot: context.slot };

    // The v1 and v2 keys go at their alphabetical place among the base keys, and `error` and `status` stay last.
    const entity: TransactionPayloadEntityBase & TransactionVersionEntity =
        context.version === 1 || context.version === 2
            ? {
                  ...head,
                  requested_compute_units: {
                      source: context.requestedComputeUnits.source,
                      value: context.requestedComputeUnits.value,
                  },
                  resource_limits: toResourceLimitsEntry(context.resourceLimits),
                  ...tail,
                  transaction_version: context.version,
              }
            : { ...head, ...tail, transaction_version: context.version };

    if (context.status === 'failed') {
        return { entity: { ...entity, error: context.err, status: context.status } };
    }
    return { entity: { ...entity, error: null, status: context.status } };
}

function toResourceLimitsEntry(limits: TransactionResourceLimits): TransactionResourceLimitsEntry {
    return {
        compute_unit_limit: limits.computeUnitLimit,
        heap_size_bytes: limits.heapSizeBytes,
        loaded_accounts_data_size_limit_bytes: limits.loadedAccountsDataSizeLimitBytes,
        priority_fee_lamports: limits.priorityFeeLamports,
    };
}
