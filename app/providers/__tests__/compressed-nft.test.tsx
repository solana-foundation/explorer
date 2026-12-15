import { screen } from '@testing-library/react';
import { Suspense } from 'react';
import { ErrorBoundary } from 'react-error-boundary';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createRootWithoutAct } from '@/app/__tests__/root-without-act';
import { connectionFailure } from '@/app/__tests__/rpc-errors';
import { stubRpcFetch } from '@/app/__tests__/rpc-fetch';
import { swrWrapper } from '@/app/__tests__/swr-hook';
import { compressedNft } from '@/app/components/account/__fixtures__/compressed-nft';

import { type CompressedNftProof, useCompressedNft, useCompressedNftProof } from '../compressed-nft';

const DAS_URL = 'https://das.example.com/';
const ASSET_ID = 'Gm5Y1GUTqNgAcYbTDRrMtFv9JRXeVXwdyTt6V6PRmXVh';

const { fetchMock, respondWith, respondWithError } = stubRpcFetch();

beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('useCompressedNft', () => {
    it('should return the asset', async () => {
        const asset = compressedNft();
        respondWith(asset);

        renderOutcome(() => useCompressedNft({ address: ASSET_ID, url: DAS_URL }));

        expect(await returnedValue()).toEqual(asset);
    });

    it.each([
        { case: 'method not found', respond: () => respondWithError({ code: -32601, message: 'Method not found' }) },
        { case: 'asset not found', respond: () => respondWithError({ code: -32000, message: 'Asset Not Found' }) },
        {
            case: 'a 404 status',
            respond: () => fetchMock.mockResolvedValueOnce(new Response('Not Found', { status: 404 })),
        },
    ])('should return null when the endpoint answers with $case', async ({ respond }) => {
        respond();

        renderOutcome(() => useCompressedNft({ address: ASSET_ID, url: DAS_URL }));

        expect(await returnedValue()).toBeNull();
    });

    it.each([
        {
            case: 'the endpoint is rate limited',
            message: 'DAS request failed with HTTP 429',
            respond: () => fetchMock.mockResolvedValueOnce(new Response('Too Many Requests', { status: 429 })),
        },
        {
            case: 'the network fails',
            message: 'fetch failed',
            respond: () => fetchMock.mockRejectedValueOnce(connectionFailure('ECONNREFUSED')),
        },
        {
            case: 'the body is not JSON',
            message: 'not valid JSON',
            respond: () => fetchMock.mockResolvedValueOnce(new Response('<html>')),
        },
    ])('should throw to the error boundary when $case', async ({ message, respond }) => {
        respond();

        renderOutcome(() => useCompressedNft({ address: ASSET_ID, url: DAS_URL }));

        expect(await screen.findByRole('alert')).toHaveTextContent(message);
    });
});

describe('useCompressedNftProof', () => {
    it('should return the proof', async () => {
        const proof: CompressedNftProof = {
            leaf: '5Ux1Bh4MZ8DLYCpYbMQ6x8Q4bbmfMmYhnMVGvTw7v4Ub',
            node_index: 16384,
            proof: ['3ZfKEtqFuHn1hgWrMdgEQ3DhBdsZrBuFdbV3AxZCfJxS'],
            root: 'EVqd9mXnswwwwsHGc8m6byRtVLDdSkcuQsbwJ1KNwWYA',
            tree_id: 'BQjwGmF7d7eFrNCQ2Kz9LsxNVVvJZY2Vq3MYuG6S4vhh',
        };
        respondWith(proof);

        renderOutcome(() => useCompressedNftProof({ address: ASSET_ID, url: DAS_URL }));

        expect(await returnedValue()).toEqual(proof);
    });

    it.each([
        {
            case: 'an error',
            message: 'Asset Proof Not Found',
            respond: () => respondWithError({ code: -32000, message: 'Asset Proof Not Found' }),
        },
        {
            case: 'a rate limit',
            message: 'DAS request failed with HTTP 429',
            respond: () => fetchMock.mockResolvedValueOnce(new Response('Too Many Requests', { status: 429 })),
        },
    ])('should throw to the error boundary when the endpoint answers with $case', async ({ message, respond }) => {
        respond();

        renderOutcome(() => useCompressedNftProof({ address: ASSET_ID, url: DAS_URL }));

        expect(await screen.findByRole('alert')).toHaveTextContent(message);
    });
});

function renderOutcome(hook: () => unknown): void {
    function Probe() {
        return <output>{JSON.stringify(hook())}</output>;
    }
    const Wrapper = swrWrapper();
    createRootWithoutAct().render(
        <Wrapper>
            <ErrorBoundary fallbackRender={({ error }) => <p role="alert">{error.message}</p>}>
                <Suspense fallback={null}>
                    <Probe />
                </Suspense>
            </ErrorBoundary>
        </Wrapper>,
    );
}

async function returnedValue(): Promise<unknown> {
    const output = await screen.findByRole('status');
    return JSON.parse(output.textContent ?? '');
}
