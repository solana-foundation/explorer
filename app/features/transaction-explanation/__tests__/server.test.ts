import { createHash } from 'node:crypto';

import { resolveProgramIdlNames } from '@entities/idl/server';
import { lookupTokenInfos } from '@entities/token-info/server';
import type { InspectedTransaction } from '@explorer/entity-inspector';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Logger } from '@/app/shared/lib/logger';

import { STUB_MODEL } from '../env';
import { PROMPT_VERSION } from '../model/explanation';
import { explainTransaction, MAX_OUTPUT_TOKENS, PROMPT } from '../server';

vi.mock('server-only', () => ({}));
vi.mock('@entities/idl/server', () => ({ resolveProgramIdlNames: vi.fn() }));
vi.mock('@entities/token-info/server', () => ({
    lookupTokenInfos: vi.fn(async () => ({ kind: 'resolved', tokens: [] })),
}));
vi.mock('@/app/shared/lib/logger', () => ({ Logger: { error: vi.fn(), warn: vi.fn() } }));

const PAYER = '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU';
const PROGRAM = 'pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA';
const MODEL = 'deepseek-chat';
const ANSWER = {
    failure: null,
    headline: [
        { index: 0, type: 'account' },
        { text: ' paid ', type: 'text' },
        { index: 0, type: 'amount' },
    ],
    kind: 'other',
    steps: [],
};

const fetchMock = vi.fn();

function inspected(logMessages: string[] = []): InspectedTransaction {
    return {
        balanceChanges: [{ account: PAYER, asset: 'sol', delta: '-0.000005' }],
        hasIdlFailure: false,
        hasSignatureStatus: true,
        hasTokenBalances: true,
        payload: {
            entity: {
                accounts: [PAYER, PROGRAM].map(address => ({
                    address,
                    signer: address === PAYER,
                    source: 'static',
                    writable: true,
                })),
                block_time: 1,
                compute_units_consumed: 1,
                confirmation_status: 'finalized',
                confirmations: 'max',
                error: null,
                fee_lamports: 5000,
                instructions: [
                    { accounts: [PAYER], data: '3Bxs', inner_instructions: [], program_id: PROGRAM, source: 'raw' },
                ],
                kind: 'transaction',
                log_messages: logMessages,
                recent_blockhash: 'GHtXQBbU',
                signature: 'signature',
                signers: [PAYER],
                slot: 1,
                status: 'success',
                transaction_version: 'legacy',
            },
        },
    };
}

function failedWithCustomError(): InspectedTransaction {
    const transaction = inspected([
        `Program ${PROGRAM} invoke [1]`,
        `Program ${PROGRAM} failed: custom program error: 0x1771`,
    ]);
    transaction.payload.entity = {
        ...transaction.payload.entity,
        error: { InstructionError: [0n, { Custom: 6001n }] },
        status: 'failed',
    };
    return transaction;
}

function readModelInput(): unknown {
    return JSON.parse(JSON.parse(fetchMock.mock.calls[0]?.[1].body).messages[1].content);
}

function completion(content: unknown, status = 200): Response {
    return Response.json({ choices: [{ message: { content } }] }, { status });
}

describe('explainTransaction', () => {
    beforeEach(() => {
        vi.stubGlobal('fetch', fetchMock);
        vi.stubEnv('TRANSACTION_EXPLANATION_API_URL', 'https://api.anthropic.com/v1');
        vi.stubEnv('TRANSACTION_EXPLANATION_API_KEY', 'key');
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.unstubAllEnvs();
        fetchMock.mockReset();
        vi.mocked(Logger.warn).mockClear();
    });

    it('should call the configured provider once with the model, the token limit and no address', async () => {
        fetchMock.mockResolvedValue(completion(`\`\`\`json\n${JSON.stringify(ANSWER)}\n\`\`\``));

        const result = await explainTransaction(inspected(), MODEL);

        expect(result).toEqual({
            isDegraded: false,
            kind: 'response',
            response: {
                explanation: {
                    failure: null,
                    headline: [
                        { address: PAYER, type: 'address' },
                        { text: ' paid ', type: 'text' },
                        { amount: { amount: '0.000005', asset: 'sol' }, type: 'amount' },
                    ],
                    kind: 'other',
                    note: null,
                    steps: [],
                },
                status: 'ok',
            },
        });
        expect(fetchMock).toHaveBeenCalledTimes(1);
        const [url, init] = fetchMock.mock.calls[0] ?? [];
        const body = JSON.parse(init.body);
        expect(String(url)).toBe('https://api.anthropic.com/v1/chat/completions');
        expect(init.headers.Authorization).toBe('Bearer key');
        expect(body).toMatchObject({ max_tokens: MAX_OUTPUT_TOKENS, model: MODEL, reasoning_effort: 'low' });
        expect(body.messages[1].content).not.toContain(PAYER);
        expect(init.signal).toBeInstanceOf(AbortSignal);
    });

    it.each([
        ['successful', inspected, null],
        ['failed', failedWithCustomError, [{ text: 'Sample failure text.', type: 'text' }]],
    ])(
        'should answer sample text for a %s transaction with the stub, without a key or a request',
        async (_name, build, failure) => {
            vi.stubEnv('TRANSACTION_EXPLANATION_API_KEY', '');

            const result = await explainTransaction(build(), STUB_MODEL);

            expect(result).toMatchObject({
                kind: 'response',
                response: { explanation: { failure, steps: [{ instructions: [1] }] }, status: 'ok' },
            });
            expect(fetchMock).not.toHaveBeenCalled();
        },
    );

    it('should join the chat completions path to a base URL that ends in a slash', async () => {
        vi.stubEnv('TRANSACTION_EXPLANATION_API_URL', 'https://api.anthropic.com/v1/');
        fetchMock.mockResolvedValue(completion(JSON.stringify(ANSWER)));

        await explainTransaction(inspected(), MODEL);

        expect(String(fetchMock.mock.calls[0]?.[0])).toBe('https://api.anthropic.com/v1/chat/completions');
    });

    it('should call the default provider when no URL is set', async () => {
        vi.stubEnv('TRANSACTION_EXPLANATION_API_URL', '');
        fetchMock.mockResolvedValue(completion(JSON.stringify(ANSWER)));

        await explainTransaction(inspected(), MODEL);

        expect(String(fetchMock.mock.calls[0]?.[0])).toBe('https://inference-api.nousresearch.com/v1/chat/completions');
    });

    it.each([
        ['text that is not JSON', completion('I cannot help with that.')],
        ['no content', completion(null)],
        [
            'an answer that fails the parse',
            completion(JSON.stringify({ ...ANSWER, headline: [{ index: 9, type: 'account' }] })),
        ],
    ])('should answer rejected when the model returns %s', async (_name, response) => {
        fetchMock.mockResolvedValue(response);

        expect(await explainTransaction(inspected(), MODEL)).toEqual({
            isDegraded: false,
            kind: 'response',
            response: { status: 'rejected' },
        });
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('should log the case that rejected an answer', async () => {
        fetchMock.mockResolvedValue(
            completion(JSON.stringify({ ...ANSWER, headline: [{ index: 9, type: 'account' }] })),
        );

        await explainTransaction(inspected(), MODEL);

        expect(Logger.warn).toHaveBeenCalledWith(
            expect.any(String),
            expect.objectContaining({ sentryExtras: expect.objectContaining({ rejectCase: 'index' }) }),
        );
    });

    it('should answer paused when the provider reports that no credit is left', async () => {
        fetchMock.mockResolvedValue(completion('', 402));

        expect(await explainTransaction(inspected(), MODEL)).toEqual({
            isDegraded: false,
            kind: 'response',
            response: { status: 'paused' },
        });
    });

    it.each([429, 503, 529])('should report an overload for the provider status %d, with one call', async status => {
        fetchMock.mockResolvedValue(completion('', status));

        expect(await explainTransaction(inspected(), MODEL)).toEqual({ kind: 'overloaded' });
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it.each([
        ['the request fails before a response', () => fetchMock.mockRejectedValue(new TypeError('fetch failed'))],
        [
            'a 200 body is not a chat completion',
            () => fetchMock.mockResolvedValue(Response.json({ error: { message: 'bad gateway' } })),
        ],
        ['a 200 body is not JSON', () => fetchMock.mockResolvedValue(new Response('<html>'))],
    ])('should report an error, not a rejected answer, when %s', async (_name, arrange) => {
        arrange();

        expect(await explainTransaction(inspected(), MODEL)).toMatchObject({ kind: 'error' });
    });

    it('should label a mint with the symbol of a verified token only, without the on-chain fallback', async () => {
        const verified = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
        const unverified = 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB';
        const transaction = inspected();
        transaction.balanceChanges = [verified, unverified].map(mint => ({
            account: PAYER,
            asset: 'token',
            delta: '1',
            mint,
        }));
        vi.mocked(lookupTokenInfos).mockResolvedValueOnce({
            kind: 'resolved',
            tokens: [
                { address: verified, decimals: 6, symbol: 'USDC', verified: true },
                { address: unverified, decimals: 6, symbol: 'USDT', verified: false },
            ],
        });
        fetchMock.mockResolvedValue(completion(JSON.stringify(ANSWER)));

        await explainTransaction(transaction, MODEL);

        const input = JSON.parse(JSON.parse(fetchMock.mock.calls[0]?.[1].body).messages[1].content);
        expect(Object.values(input.labels)).toEqual(['USDC']);
        expect(vi.mocked(lookupTokenInfos).mock.calls[0]?.[0]).not.toHaveProperty('includeOnChainFallback');
    });

    it.each([
        ['an IDL fetch failed', (transaction: InspectedTransaction) => void (transaction.hasIdlFailure = true)],
        [
            'the token lookup is unavailable',
            () => void vi.mocked(lookupTokenInfos).mockResolvedValueOnce({ kind: 'unavailable' }),
        ],
        [
            'the token lookup throws',
            () => void vi.mocked(lookupTokenInfos).mockRejectedValueOnce(new Error('fetch failed')),
        ],
    ])('should mark an answer as degraded when %s', async (_name, arrange) => {
        const transaction = inspected();
        transaction.balanceChanges = [
            { account: PAYER, asset: 'token', delta: '1', mint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v' },
        ];
        arrange(transaction);
        fetchMock.mockResolvedValue(completion(JSON.stringify(ANSWER)));

        expect(await explainTransaction(transaction, MODEL)).toMatchObject({
            isDegraded: true,
            response: { status: 'ok' },
        });
    });

    it.each([
        [
            'metadata',
            (transaction: InspectedTransaction) => {
                transaction.payload.entity = { ...transaction.payload.entity, error: null, status: 'unknown' };
            },
        ],
        ['token balances', (transaction: InspectedTransaction) => void (transaction.hasTokenBalances = false)],
    ])('should make no model call for a transaction without %s', async (_name, arrange) => {
        const transaction = inspected();
        arrange(transaction);

        expect(await explainTransaction(transaction, MODEL)).toEqual({ kind: 'metadata-unavailable' });
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('should give the model the IDL name of the custom error of the failed program', async () => {
        vi.mocked(resolveProgramIdlNames).mockResolvedValueOnce({
            programName: undefined,
            resolveErrorName: code => (code === 6001 ? 'SlippageExceeded' : undefined),
            resolveInstructionName: undefined,
        });
        fetchMock.mockResolvedValue(completion(JSON.stringify(ANSWER)));

        await explainTransaction(failedWithCustomError(), MODEL);

        expect(vi.mocked(resolveProgramIdlNames).mock.calls[0]?.[1]).toBe(PROGRAM);
        expect(readModelInput()).toMatchObject({ error_name: 'SlippageExceeded', failed_instruction: 1 });
    });

    it('should call the model without an error name when the IDL has no name for the code', async () => {
        vi.mocked(resolveProgramIdlNames).mockResolvedValueOnce(undefined);
        fetchMock.mockResolvedValue(completion(JSON.stringify(ANSWER)));

        await explainTransaction(failedWithCustomError(), MODEL);

        expect(readModelInput()).not.toHaveProperty('error_name');
        expect(readModelInput()).toMatchObject({ failed_instruction: 1 });
    });

    it('should make no model call when the IDL fetch fails', async () => {
        vi.mocked(resolveProgramIdlNames).mockRejectedValueOnce(new Error('fetch failed'));

        expect(await explainTransaction(failedWithCustomError(), MODEL)).toEqual({ kind: 'idl-unavailable' });
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('should report an error when the provider rejects the key', async () => {
        fetchMock.mockResolvedValue(completion('', 401));

        expect(await explainTransaction(inspected(), MODEL)).toMatchObject({ kind: 'error' });
    });

    it('should report an error and make no call when the key is not set', async () => {
        vi.stubEnv('TRANSACTION_EXPLANATION_API_KEY', '');

        expect(await explainTransaction(inspected(), MODEL)).toMatchObject({ kind: 'error' });
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('should report a timeout when the model does not answer in time', async () => {
        fetchMock.mockRejectedValue(new DOMException('The operation timed out.', 'TimeoutError'));

        expect(await explainTransaction(inspected(), MODEL)).toEqual({ kind: 'timeout' });
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('should answer too-large and make no call for a transaction over the input cap without its logs', async () => {
        const transaction = inspected();
        const [instruction] = transaction.payload.entity.instructions;
        transaction.payload.entity.instructions = Array.from({ length: 600 }, () => instruction).flatMap(
            entry => entry ?? [],
        );

        expect(await explainTransaction(transaction, MODEL)).toEqual({
            isDegraded: false,
            kind: 'response',
            response: { status: 'too-large' },
        });
        expect(fetchMock).not.toHaveBeenCalled();
    });
});

describe('PROMPT', () => {
    it('should change PROMPT_VERSION with every edit of the prompt', () => {
        const hash = createHash('sha256').update(PROMPT).digest('hex').slice(0, 12);

        expect({ hash, version: PROMPT_VERSION }).toEqual({ hash: '1af0bd642b71', version: '10' });
    });
});
