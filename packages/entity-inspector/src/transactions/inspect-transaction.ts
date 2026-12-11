import type { SupportedCluster } from '../config.js';
import { consoleLogger, type InspectorLogger, ns } from '../logger.js';
import type { ResolveIdlClient } from '../enrichments/idl-clients.js';
import { createIdlClientResolver } from '../enrichments/idl-clients.js';
import { createRpcClient, type RpcClient } from '../rpc/rpc.js';
import { toLoggedError } from '../shared/logged-error.js';
import type { EntityInspectorConfig } from '../types.js';
import { type BalanceChange, getBalanceChanges } from './balance-changes.js';
import { buildTransactionPayload } from './build-payload.js';
import { decodeTransactionInstructions } from './decode-instructions.js';
import { normalizeTransactionProbe } from './normalizer.js';
import type { DecodeInstructionFallback, TransactionPayloadOutput } from './types.js';

export type TransactionInspectorDependencies = {
    decodeInstructionFallback?: DecodeInstructionFallback;
    fetchSignatureStatus: RpcClient['fetchSignatureStatus'];
    fetchTransaction: RpcClient['fetchTransaction'];
    logger?: InspectorLogger | undefined;
    resolveIdlClient?: ResolveIdlClient;
};

export type InspectedTransaction = {
    payload: TransactionPayloadOutput;
    balanceChanges: BalanceChange[];
    /** False when the signature status fetch failed, so the payload holds no confirmation status. */
    hasSignatureStatus: boolean;
};

export type InspectTransaction = (signature: string, cluster: SupportedCluster) => Promise<InspectedTransaction | null>;

/**
 * Fetches and decodes a finalized transaction, or resolves `null` when the cluster has none.
 *
 * @throws when the RPC fails or returns a transaction the inspector cannot read.
 */
export async function inspectTransaction(
    signature: string,
    cluster: SupportedCluster,
    dependencies: TransactionInspectorDependencies,
): Promise<InspectedTransaction | null> {
    const logger = dependencies.logger ?? consoleLogger;
    const [transactionProbe, signatureStatus] = await Promise.all([
        dependencies.fetchTransaction(signature, cluster),
        // Confirmation detail is best-effort — its outage must not take down the whole lookup.
        dependencies.fetchSignatureStatus(signature, cluster).catch(error => {
            logger.warn(ns('inspect_entity signature status fetch failed'), {
                error: toLoggedError(error),
                identifier: signature,
            });
            return null;
        }),
    ]);

    const transactionContext = normalizeTransactionProbe(signature, transactionProbe, signatureStatus, logger);
    if (transactionProbe === null || transactionContext === null) {
        return null;
    }

    const { resolveIdlClient } = dependencies;
    const instructions = await decodeTransactionInstructions(transactionContext, {
        logger,
        ...(dependencies.decodeInstructionFallback
            ? { decodeInstructionFallback: dependencies.decodeInstructionFallback }
            : {}),
        ...(resolveIdlClient
            ? { resolveIdlClient: (programAddress: string) => resolveIdlClient(programAddress, cluster) }
            : {}),
    });

    return {
        balanceChanges: getBalanceChanges(transactionProbe.meta, transactionContext.accountKeys),
        hasSignatureStatus: signatureStatus !== null,
        payload: buildTransactionPayload(transactionContext, instructions),
    };
}

/** The transaction reader behind `/mcp`, for a host app that needs the payload without an MCP request. */
export function createTransactionInspector(
    config: Pick<EntityInspectorConfig, 'decodeInstructionFallback' | 'logger' | 'rpcEndpoints'>,
): InspectTransaction {
    const logger = config.logger ?? consoleLogger;
    const { fetchSignatureStatus, fetchTransaction } = createRpcClient(config.rpcEndpoints);
    const dependencies: TransactionInspectorDependencies = {
        fetchSignatureStatus,
        fetchTransaction,
        logger,
        resolveIdlClient: createIdlClientResolver(config.rpcEndpoints, logger),
        ...(config.decodeInstructionFallback ? { decodeInstructionFallback: config.decodeInstructionFallback } : {}),
    };
    return (signature, cluster) => inspectTransaction(signature, cluster, dependencies);
}
