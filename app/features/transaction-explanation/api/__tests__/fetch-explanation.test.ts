import { gen } from '@__fixtures__/gen';
import { getBase58Decoder } from '@solana/kit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { reported } from '@/app/__tests__/rpc-errors';
import { Logger } from '@/app/shared/lib/logger';

import { PROMPT_VERSION } from '../../config';
import { fetchExplanation } from '../fetch-explanation';

const SIGNATURE = '5DUyKAoiJK1teBs1d3UGX2W1q3TdoUndiV2s5SEoTmdDbKdQ3C3QDT2g4UKEubUpG7foypAmZoXPXKdooPrWnhoB';
const EXPLANATION = {
    failure: null,
    headline: [{ text: 'Paid a fee', type: 'text' }],
    kind: 'other',
    note: null,
    steps: [],
};
const fetchMock = vi.fn();

vi.mock('@/app/shared/lib/logger', () => ({ Logger: { warn: vi.fn() } }));

describe('fetchExplanation', () => {
    beforeEach(() => vi.stubGlobal('fetch', fetchMock));
    afterEach(() => {
        vi.unstubAllGlobals();
        vi.unstubAllEnvs();
        fetchMock.mockReset();
        vi.mocked(Logger.warn).mockClear();
    });

    it('should request the route with no query string, and return a valid explanation', async () => {
        fetchMock.mockResolvedValue(Response.json({ explanation: EXPLANATION, status: 'ok' }));

        expect(await fetchExplanation(SIGNATURE)).toEqual({
            explanation: EXPLANATION,
            status: 'ready',
        });
        expect(fetchMock).toHaveBeenCalledWith(`/api/transaction-explanation/${SIGNATURE}`);
    });

    it.each([
        ['lowercase', gen.transactionId(1)],
        ['uppercase', gen.transactionId(1).toUpperCase()],
    ])('should request the base58 key of a version 2 ID in %s hex', async (_case, id) => {
        const key = getBase58Decoder().decode(Buffer.concat([Buffer.from(id, 'hex'), Buffer.alloc(32, 0xff)]));
        fetchMock.mockResolvedValue(Response.json({ status: 'rejected' }));

        await fetchExplanation(id);

        expect(fetchMock).toHaveBeenCalledWith(expect.stringMatching(`/${key}$`));
    });

    it('should add the cache version of the environment to the request, encoded', async () => {
        vi.stubEnv('NEXT_PUBLIC_TRANSACTION_EXPLANATION_CACHE_VERSION', '2&x');
        fetchMock.mockResolvedValue(Response.json({ status: 'rejected' }));

        await fetchExplanation(SIGNATURE);

        expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining(`/${SIGNATURE}?v=${PROMPT_VERSION}-2%26x`));
    });

    it.each(['rejected', 'too-large', 'paused'])(
        'should give the reason %s for that status in a 200 body',
        async status => {
            fetchMock.mockResolvedValue(Response.json({ status }));

            expect(await fetchExplanation(SIGNATURE)).toEqual({ reason: status, status: 'unavailable' });
        },
    );

    it.each([
        [
            'rate-limited',
            'a 429 from the firewall with a body that is not JSON',
            () => new Response('Too Many Requests', { status: 429 }),
        ],
        [
            'refused',
            'a 429 with the challenge header',
            () => new Response('<html>', { headers: { 'x-vercel-mitigated': 'challenge' }, status: 429 }),
        ],
        ['refused', 'the status of the bot response', () => Response.json({ error: 'bot' }, { status: 401 })],
        ['outdated', 'a 410', () => Response.json({ error: 'x' }, { status: 410 })],
        [
            'invalid-body',
            'a 200 body that fails the struct',
            () => Response.json({ explanation: { kind: 'swap' }, status: 'ok' }),
        ],
        ['error', 'a 200 body that is not JSON', () => new Response('<html>')],
        ['error', 'a 503 for a failed function', () => new Response('', { status: 503 })],
    ])('should give the reason %s for %s', async (reason, _name, respond) => {
        fetchMock.mockResolvedValue(respond());

        expect(await fetchExplanation(SIGNATURE)).toEqual({ reason, status: 'unavailable' });
    });

    it('should report a body that fails the struct from the browser', async () => {
        fetchMock.mockResolvedValue(Response.json({ explanation: { ...EXPLANATION, headline: 'Paid' }, status: 'ok' }));

        await fetchExplanation(SIGNATURE);

        expect(Logger.warn).toHaveBeenCalledWith(
            expect.any(String),
            reported(
                {
                    failures: expect.arrayContaining(['explanation.headline: array']),
                    query: '',
                    signature: SIGNATURE,
                },
                'always',
            ),
        );
    });

    it('should give the reason error when the request fails on the network', async () => {
        fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));

        expect(await fetchExplanation(SIGNATURE)).toEqual({ reason: 'error', status: 'unavailable' });
    });
});
