import { gen } from '@__fixtures__/gen';
import { V2_TRANSACTION_ID } from '@entities/transaction-data/__fixtures__/wire-transactions';
import {
    getTxShareData,
    type OgGlows,
    TxImageNotAvailable,
    type TxShareData,
} from '@features/transaction-share/server';
import { Cluster } from '@utils/cluster';
import { ImageResponse } from 'next/og';
import { NextRequest } from 'next/server';
import { assert, beforeEach, describe, expect, it, vi } from 'vitest';

import { GET } from '../route';

vi.mock('next/og', () => ({
    ImageResponse: vi.fn(function () {
        return new Response('mock-image-response', {
            headers: { 'Content-Type': 'image/png' },
            status: 200,
        });
    }),
}));

vi.mock('@features/transaction-share/server', () => ({
    BaseTxImage: vi.fn(() => null),
    TxImageNotAvailable: vi.fn(() => null),
    getTxShareData: vi.fn(),
    loadOgGlows: vi.fn(async () => ({ failed: 'data:image/png;base64,failed', success: 'data:image/png;base64,ok' })),
}));

vi.mock('@/app/shared/lib/og/fonts', async importOriginal => ({
    ...(await importOriginal<typeof import('@/app/shared/lib/og/fonts')>()),
    loadOgFonts: vi.fn(async () => []),
}));

const SIGNATURE = gen.signature(1);
const RESOLVED_CACHE_CONTROL = 'public, max-age=1800, s-maxage=1800, stale-while-revalidate=60';
// Shorter on purpose: the fallback is only correct until the transaction propagates.
const FALLBACK_CACHE_CONTROL = 'public, max-age=60, s-maxage=60, stale-while-revalidate=60';

const shareData: TxShareData = {
    dateUtc: 'Aug 31, 2026 at 11:00:00 UTC',
    fee: '0.000005 SOL',
    instructions: [],
    signature: SIGNATURE,
    slot: Number(gen.slot(1)),
    status: 'success',
};

/** A request in the shape `getTxOgImageUrl` emits, which is the only shape the route accepts. */
function makeRequest(signature: string, cluster?: string) {
    return makeRawRequest(signature, cluster === undefined ? '' : `?cluster=${cluster}`);
}

/** A request with the query written out, for the shapes only a hand-edited URL produces. */
function makeRawRequest(signature: string, query: string) {
    return new NextRequest(`http://localhost:3000/og/tx/${signature}${query}`);
}

function makeProps(signature: string) {
    return { params: Promise.resolve({ signature }) };
}

describe('should handle GET /og/tx/[signature]', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        vi.spyOn(console, 'error').mockImplementation(() => {});
        vi.mocked(getTxShareData).mockResolvedValue({ data: shareData, kind: 'ok' });
    });

    it('should return a PNG with 30 minute cache headers for a valid signature', async () => {
        const response = await GET(makeRequest(SIGNATURE), makeProps(SIGNATURE));

        expect(response.status).toBe(200);
        expect(response.headers.get('Content-Type')).toBe('image/png');
        expect(response.headers.get('Cache-Control')).toBe(RESOLVED_CACHE_CONTROL);
    });

    it('should accept a v2 transaction ID', async () => {
        const response = await GET(makeRequest(V2_TRANSACTION_ID), makeProps(V2_TRANSACTION_ID));

        expect(response.status).toBe(200);
        expect(getTxShareData).toHaveBeenCalledWith(V2_TRANSACTION_ID, Cluster.Mainnet);
    });

    it('should resolve a v2 transaction against edgenet when the cluster param is edgenet', async () => {
        const response = await GET(makeRequest(V2_TRANSACTION_ID, 'edgenet'), makeProps(V2_TRANSACTION_ID));

        expect(response.status).toBe(200);
        expect(getTxShareData).toHaveBeenCalledWith(V2_TRANSACTION_ID, Cluster.Edgenet);
    });

    it('should return 400 for an invalid transaction signature', async () => {
        const response = await GET(makeRequest('not-a-signature'), makeProps('not-a-signature'));

        expect(response.status).toBe(400);
        expect(await response.text()).toBe('Invalid transaction signature');
        expect(getTxShareData).not.toHaveBeenCalled();
    });

    it('should return 400 for a signature with a character outside the base58 alphabet', async () => {
        const signature = '5xJkP9v71VQpwSxvySDX5hzjZ8vSbnsNJs3EaUSSm9hiaA2c98KlmNQxRtsFgh7Lp';
        const response = await GET(makeRequest(signature), makeProps(signature));

        expect(response.status).toBe(400);
        expect(await response.text()).toBe('Invalid transaction signature');
        expect(getTxShareData).not.toHaveBeenCalled();
    });

    it.each([
        ['is custom', 'custom'],
        ['is not a known slug', 'sandbox'],
    ])('should return 400 when the cluster param %s', async (_reason, cluster) => {
        const response = await GET(makeRequest(SIGNATURE, cluster), makeProps(SIGNATURE));

        expect(response.status).toBe(400);
        expect(await response.text()).toBe('Invalid cluster');
        expect(getTxShareData).not.toHaveBeenCalled();
    });

    // Every rejection below keeps one URL per card reaching the node. The CDN keys on the whole query, so a
    // shape that still parses to a valid cluster is a fresh miss that repeats the whole render.
    it.each([
        ['a param rides along with a valid cluster', '?cluster=devnet&bust=1'],
        ['an unrecognized param arrives without a cluster', '?bust=1'],
        ['the cluster param is repeated', '?cluster=devnet&cluster=devnet'],
    ])('should return 400 when %s', async (_reason, query) => {
        const response = await GET(makeRawRequest(SIGNATURE, query), makeProps(SIGNATURE));

        expect(response.status).toBe(400);
        expect(await response.text()).toBe('Invalid cluster');
        expect(getTxShareData).not.toHaveBeenCalled();
    });

    it('should fallback cluster to mainnet when the cluster param is absent', async () => {
        const response = await GET(makeRequest(SIGNATURE), makeProps(SIGNATURE));

        expect(response.status).toBe(200);
        expect(getTxShareData).toHaveBeenCalledWith(SIGNATURE, Cluster.Mainnet);
    });

    it('should resolve against devnet when the cluster param is devnet', async () => {
        const response = await GET(makeRequest(SIGNATURE, 'devnet'), makeProps(SIGNATURE));

        expect(response.status).toBe(200);
        expect(getTxShareData).toHaveBeenCalledWith(SIGNATURE, Cluster.Devnet);
    });

    it('should return 200 fallback when the transaction is not found', async () => {
        vi.mocked(getTxShareData).mockResolvedValue({ kind: 'not-found' });

        const response = await GET(makeRequest(SIGNATURE), makeProps(SIGNATURE));

        expect(response.status).toBe(200);
        expect(response.headers.get('Content-Type')).toBe('image/png');
        // A just-landed transaction reads as not-found, so this card must expire long before a resolved one.
        expect(response.headers.get('Cache-Control')).toBe(FALLBACK_CACHE_CONTROL);
        const call = vi.mocked(ImageResponse).mock.calls[0];
        assert.isDefined(call);
        const [element] = call;
        // `ReactElement` declares its props as `unknown`, so the shape this route passes is named here.
        expect((element.props as { data?: TxShareData }).data).toBeUndefined();
    });

    it('should hand the card both glows', async () => {
        await GET(makeRequest(SIGNATURE), makeProps(SIGNATURE));

        const call = vi.mocked(ImageResponse).mock.calls[0];
        assert.isDefined(call);
        const [element] = call;
        // `ReactElement` declares its props as `unknown`, so the shape this route passes is named here.
        expect((element.props as { glows?: OgGlows }).glows).toEqual({
            failed: 'data:image/png;base64,failed',
            success: 'data:image/png;base64,ok',
        });
    });

    it('should return 502 when the data layer errors', async () => {
        vi.mocked(getTxShareData).mockResolvedValue({ error: new Error('rpc unreachable'), kind: 'error' });

        const response = await GET(makeRequest(SIGNATURE), makeProps(SIGNATURE));

        expect(response.status).toBe(502);
        expect(await response.text()).toBe('Failed to fetch transaction data');
    });

    it.each([
        { cluster: undefined, name: 'mainnet' },
        { cluster: 'devnet', name: 'devnet' },
    ])('should return 504 when the RPC budget runs out on $name', async ({ cluster }) => {
        vi.mocked(getTxShareData).mockResolvedValue({ kind: 'rpc-budget-timeout' });

        const response = await GET(makeRequest(SIGNATURE, cluster), makeProps(SIGNATURE));

        expect(response.status).toBe(504);
        expect(await response.text()).toBe('Transaction request timed out due to budget limit');
        expect(ImageResponse).not.toHaveBeenCalled();
    });

    it('should return the not-available card with the fallback cache when the RPC budget runs out on testnet', async () => {
        vi.mocked(getTxShareData).mockResolvedValue({ kind: 'rpc-budget-timeout' });

        const response = await GET(makeRequest(SIGNATURE, 'testnet'), makeProps(SIGNATURE));

        expect(response.status).toBe(200);
        expect(response.headers.get('Content-Type')).toBe('image/png');
        expect(response.headers.get('Cache-Control')).toBe(FALLBACK_CACHE_CONTROL);
        const call = vi.mocked(ImageResponse).mock.calls[0];
        assert.isDefined(call);
        const [element] = call;
        expect(element.type).toBe(TxImageNotAvailable);
        expect((element.props as { signature?: string }).signature).toBe(SIGNATURE);
    });

    it('should return 500 when image generation fails', async () => {
        vi.mocked(ImageResponse).mockImplementationOnce(function () {
            throw new Error('Render failed');
        });

        const response = await GET(makeRequest(SIGNATURE), makeProps(SIGNATURE));

        expect(response.status).toBe(500);
        expect(await response.text()).toBe('Failed to process request');
    });
});
