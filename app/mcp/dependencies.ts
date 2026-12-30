// Fails the build if this module (which reads key-bearing RPC env) is ever imported into a client bundle.
import 'server-only';

import type { EntityInspectorConfig, McpRequestHandler } from '@explorer/entity-inspector';

import { decodeInstructionFallback, inspectorLogger, resolveServerRpcEndpoints } from '@/app/entity-inspector/server';
import { MCP_ENABLED_CLUSTER_NAMES } from '@/app/shared/config/mcp-clusters';
import { wrapMcpServerWithSentry } from '@/app/shared/lib/sentry/server';
import { programNameByAddress } from '@/app/utils/programs';

import { createMcpTrack } from './telemetry';

const resolveProgramName: NonNullable<EntityInspectorConfig['resolveProgramName']> = programNameByAddress;

/** The endpoints of `/mcp` only: its own RPC per cluster, else the server RPC. */
function resolveRpcEndpoints(): EntityInspectorConfig['rpcEndpoints'] {
    const server = resolveServerRpcEndpoints();
    return {
        devnet: process.env.MCP_SOLANA_RPC_URL_DEVNET || server.devnet,
        'mainnet-beta': process.env.MCP_SOLANA_RPC_URL_MAINNET_BETA || server['mainnet-beta'],
        testnet: process.env.MCP_SOLANA_RPC_URL_TESTNET || server.testnet,
    };
}

let handlerPromise: Promise<McpRequestHandler> | undefined;

/** Lazy so a disabled endpoint never loads the MCP package. */
export function getMcpRequestHandler(): Promise<McpRequestHandler> {
    if (!handlerPromise) {
        handlerPromise = importRequestHandler().catch(error => {
            // Clear the cache on failure so a transient import error isn't stuck until redeploy.
            handlerPromise = undefined;
            throw error;
        });
    }
    return handlerPromise;
}

async function importRequestHandler(): Promise<McpRequestHandler> {
    const { createMcpRequestHandler } = await import('@explorer/entity-inspector');
    return createMcpRequestHandler({
        decodeInstructionFallback,
        enabledClusterNames: MCP_ENABLED_CLUSTER_NAMES,
        logger: inspectorLogger,
        resolveProgramName,
        rpcEndpoints: resolveRpcEndpoints(),
        track: createMcpTrack(),
        // Sentry auto-instruments tool calls with spans + error capture (dev-facing observability).
        wrapServer: wrapMcpServerWithSentry,
    });
}
