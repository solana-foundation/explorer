import type { IdlClient } from '@explorer/idl-decode';
import { toSafeError } from '@explorer/utils';

import type { SupportedCluster } from '../config.js';
import { consoleLogger, type InspectorLogger, ns } from '../logger.js';
import type { ResolveIdlClient } from '../enrichments/idl-clients.js';
import { createIdlClientResolver } from '../enrichments/idl-clients.js';
import { assertValidRpcEndpoint } from '../rpc/resolve-rpc-endpoint.js';
import { createRpcClient, type RpcClient } from '../rpc/rpc.js';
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

export type IdlNames = Pick<IdlClient, 'instructionName' | 'programName'>;

export type InspectedTransaction = {
    payload: TransactionPayloadOutput;
    balanceChanges: BalanceChange[];
    /** The names in each fetched IDL, by program address. They also name an instruction that did not decode. */
    idlNames: ReadonlyMap<string, IdlNames>;
    /** Whether a published IDL is broken, so an instruction can lack a decode until the author repairs the IDL. */
    hasUnreadableIdl: boolean;
    /** Whether an IDL fetch failed, so an instruction can lack a decode that a later call gives. */
    hasIdlFailure: boolean;
    hasSignatureStatus: boolean;
    /** Whether the RPC reported both token balance lists; an empty list counts as reported. */
    hasTokenBalances: boolean;
};

export type InspectTransaction = (signature: string, cluster: SupportedCluster) => Promise<InspectedTransaction | null>;

export async function inspectTransaction(
    signature: string,
    cluster: SupportedCluster,
    dependencies: TransactionInspectorDependencies,
): Promise<Omit<InspectedTransaction, 'hasIdlFailure' | 'hasUnreadableIdl' | 'idlNames'> | null> {
    const logger = dependencies.logger ?? consoleLogger;
    const [transactionProbe, signatureStatus] = await Promise.all([
        dependencies.fetchTransaction(signature, cluster),
        // Confirmation detail is best-effort — its outage must not take down the whole lookup.
        dependencies.fetchSignatureStatus(signature, cluster).catch(error => {
            logger.warn(ns('signature status fetch failed'), {
                error: toSafeError(error),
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
        hasTokenBalances: Boolean(transactionProbe.meta?.preTokenBalances && transactionProbe.meta.postTokenBalances),
        payload: buildTransactionPayload(transactionContext, instructions),
    };
}

export function createTransactionInspector(
    config: Pick<EntityInspectorConfig, 'decodeInstructionFallback' | 'logger' | 'rpcEndpoints'>,
): InspectTransaction {
    const logger = config.logger ?? consoleLogger;
    const { fetchSignatureStatus, fetchTransaction } = createRpcClient(config.rpcEndpoints);
    const dependencies: TransactionInspectorDependencies = {
        fetchSignatureStatus,
        fetchTransaction,
        logger,
        ...(config.decodeInstructionFallback ? { decodeInstructionFallback: config.decodeInstructionFallback } : {}),
    };
    return async (signature, cluster) => {
        assertValidRpcEndpoint(cluster, config.rpcEndpoints[cluster]);
        let hasIdlFailure = false;
        let hasUnreadableIdl = false;
        const fetchIdlClient = createIdlClientResolver(config.rpcEndpoints, logger, failure => {
            if (failure === 'unavailable') hasIdlFailure = true;
            else hasUnreadableIdl = true;
        });
        const idlNames = new Map<string, IdlNames>();
        const resolveIdlClient: ResolveIdlClient = async (programAddress, idlCluster) => {
            const client = await fetchIdlClient(programAddress, idlCluster);
            if (client) idlNames.set(programAddress, client);
            return client;
        };
        const inspected = await inspectTransaction(signature, cluster, { ...dependencies, resolveIdlClient });
        return inspected && { ...inspected, hasIdlFailure, hasUnreadableIdl, idlNames };
    };
}
