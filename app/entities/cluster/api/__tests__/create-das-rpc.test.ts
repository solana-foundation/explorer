import { createClient } from '@solana/kit';
import { describe, expect, it } from 'vitest';

import { stubRpcFetch } from '@/app/__tests__/rpc-fetch';

import { createDasRpc, das } from '../create-das-rpc';

const DAS_URL = 'https://das.example.com/';
const ASSET_ID = 'Gm5Y1GUTqNgAcYbTDRrMtFv9JRXeVXwdyTt6V6PRmXVh';

const { fetchMock, requestBody, respondWith, respondWithError } = stubRpcFetch();

describe('das', () => {
    it('should add DAS to a client and keep what the client already has', async () => {
        respondWith({ id: ASSET_ID });
        const client = createClient({ chain: 'solana:mainnet' }).use(das({ url: DAS_URL }));

        await client.das.getAsset({ id: ASSET_ID }).send();

        expect(fetchMock).toHaveBeenCalledWith(DAS_URL, expect.anything());
        expect(client.chain).toBe('solana:mainnet');
    });
});

describe('createDasRpc', () => {
    it('should send the method to the url with the id as named params', async () => {
        respondWith({ id: ASSET_ID });

        await createDasRpc(DAS_URL).getAsset({ id: ASSET_ID }).send();

        expect(fetchMock).toHaveBeenCalledWith(DAS_URL, expect.anything());
        expect(requestBody()).toMatchObject({ method: 'getAsset', params: { id: ASSET_ID } });
    });

    it('should return a JSON-RPC error as the response', async () => {
        respondWithError({ code: -32000, message: 'Asset Not Found' });

        const response = await createDasRpc(DAS_URL).getAsset({ id: ASSET_ID }).send();

        expect(response).toMatchObject({ error: { code: -32000, message: 'Asset Not Found' } });
    });
});
