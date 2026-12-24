import { afterEach, describe, expect, it, vi } from 'vitest';

import { getMcpRequestHandler } from '../dependencies';

const inspector = vi.hoisted(() => ({ createMcpRequestHandler: vi.fn(() => vi.fn()) }));
vi.mock('@explorer/entity-inspector', () => inspector);

describe('getMcpRequestHandler', () => {
    afterEach(() => {
        vi.unstubAllEnvs();
    });

    it('should prefer the RPC of /mcp to the server RPC', async () => {
        vi.stubEnv('MAINNET_RPC_URL', 'https://server.rpc.address');
        vi.stubEnv('MCP_SOLANA_RPC_URL_MAINNET_BETA', 'https://mcp.rpc.address');

        await getMcpRequestHandler();

        expect(inspector.createMcpRequestHandler).toHaveBeenCalledWith(
            expect.objectContaining({
                rpcEndpoints: expect.objectContaining({ 'mainnet-beta': 'https://mcp.rpc.address' }),
            }),
        );
    });
});
