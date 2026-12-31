import { afterEach, describe, expect, it, vi } from 'vitest';

import { POST } from '../route';

const send = (cluster: string, method: string) =>
    POST(
        new Request(`https://example.com/api/network-read?cluster=${cluster}`, {
            body: JSON.stringify({ id: '1', jsonrpc: '2.0', method }),
            headers: { 'content-type': 'application/json' },
            method: 'POST',
        }),
    );
afterEach(() => vi.unstubAllGlobals());
describe('network reads', () => {
    it('should preserve large RPC integers', async () => {
        const body = '{"result":999999999999999999}';
        const fetcher = vi.fn().mockResolvedValue(new Response(body));
        vi.stubGlobal('fetch', fetcher);
        expect(await (await send('mainnet-beta', 'getSlot')).text()).toBe(body);
        expect(fetcher).toHaveBeenCalledWith('https://api.mainnet.solana.com', expect.anything());
    });
    it('should restrict reads to built-in clusters and known methods', async () => {
        const fetcher = vi.fn();
        vi.stubGlobal('fetch', fetcher);
        expect((await send('custom', 'getSlot')).status).toBe(400);
        expect((await send('devnet', 'unknown')).status).toBe(400);
        expect(fetcher).not.toHaveBeenCalled();
    });
});
