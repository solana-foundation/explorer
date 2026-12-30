import { gen } from '@__fixtures__/gen';
import { resolveProgramIdlNames } from '@entities/idl/server';
import { lookupTokenInfos } from '@entities/token-info/server';
import type { InspectedTransaction } from '@explorer/entity-inspector';
import { TOKEN_PROGRAM_ADDRESS } from '@solana-program/token';
import { Cluster } from '@utils/cluster';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { connectionFailure, reported } from '@/app/__tests__/rpc-errors';
import { Logger } from '@/app/shared/lib/logger';

import { MAX_OUTPUT_TOKENS, MODEL_TIMEOUT_MS } from '../config';
import { explainTransaction } from '../server';

vi.mock('server-only', () => ({}));
vi.mock('@entities/idl/server', () => ({ resolveProgramIdlNames: vi.fn() }));
vi.mock('@entities/token-info/server', () => ({
    lookupTokenInfos: vi.fn(async () => ({ kind: 'resolved', tokens: [] })),
}));
vi.mock('@/app/shared/lib/logger', () => ({ Logger: { error: vi.fn(), warn: vi.fn() } }));

const PAYER = gen.address(1);
const PROGRAM = gen.address(2);
const MINT = gen.mint(1);
const MODEL = 'z-ai/glm-5.3-flash';
const CONTEXT = { cluster: Cluster.Mainnet, model: MODEL } as const;
const ANSWER = {
    failure: null,
    headline: {
        segments: [
            { index: 0, type: 'account' },
            { text: ' paid ', type: 'text' },
            { index: 0, type: 'amount' },
        ],
    },
    kind: 'other',
    note: null,
    steps: [],
};

const TIMEOUT = new DOMException('The operation timed out.', 'TimeoutError');

const fetchMock = vi.fn();

function inspected(logMessages: string[] = []): InspectedTransaction {
    return {
        balanceChanges: [{ account: PAYER, asset: 'sol', delta: '-0.000005' }],
        hasIdlFailure: false,
        hasSignatureStatus: true,
        hasTokenBalances: true,
        hasUnreadableIdl: false,
        idlNames: new Map(),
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
    return Response.json({ choices: [{ finish_reason: 'length', message: { content } }] }, { status });
}

function unreadable(error: Error, status: number): Response {
    return Object.assign(new Response('', { status }), { text: () => Promise.reject(error) });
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

    it('should call the configured provider once with the model, both limits and no address', async () => {
        const { signal } = new AbortController();
        const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValueOnce(signal);
        fetchMock.mockResolvedValue(completion(`\`\`\`json\n${JSON.stringify(ANSWER)}\n\`\`\``));

        const result = await explainTransaction(CONTEXT, inspected());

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
        expect(timeout).toHaveBeenLastCalledWith(MODEL_TIMEOUT_MS);
        expect(init.signal).toBe(signal);
    });

    it('should join the chat completions path to a base URL that ends in a slash', async () => {
        vi.stubEnv('TRANSACTION_EXPLANATION_API_URL', 'https://api.anthropic.com/v1/');
        fetchMock.mockResolvedValue(completion(JSON.stringify(ANSWER)));

        await explainTransaction(CONTEXT, inspected());

        expect(String(fetchMock.mock.calls[0]?.[0])).toBe('https://api.anthropic.com/v1/chat/completions');
    });

    it('should call the default provider when no URL is set', async () => {
        vi.stubEnv('TRANSACTION_EXPLANATION_API_URL', '');
        fetchMock.mockResolvedValue(completion(JSON.stringify(ANSWER)));

        await explainTransaction(CONTEXT, inspected());

        expect(String(fetchMock.mock.calls[0]?.[0])).toBe('https://inference-api.nousresearch.com/v1/chat/completions');
    });

    it.each([
        ['text that is not JSON', completion('I cannot help with that.')],
        ['no content', completion(null)],
        [
            'an answer that fails the parse',
            completion(JSON.stringify({ ...ANSWER, headline: { segments: [{ index: 9, type: 'account' }] } })),
        ],
    ])('should answer rejected when the model returns %s', async (_name, response) => {
        fetchMock.mockResolvedValue(response);

        expect(await explainTransaction(CONTEXT, inspected())).toEqual({
            isDegraded: false,
            kind: 'response',
            response: { status: 'rejected' },
        });
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('should log the case, the field, and the token that rejected an answer, and why the model stopped', async () => {
        fetchMock.mockResolvedValue(
            completion(JSON.stringify({ ...ANSWER, headline: { segments: [{ index: 9, type: 'account' }] } })),
        );

        await explainTransaction(CONTEXT, inspected());

        expect(Logger.warn).toHaveBeenCalledWith(
            expect.any(String),
            reported({ detail: 'account 9', finishReason: 'length', path: 'headline', rejectCase: 'index' }),
        );
    });

    it('should report the whole model input of a rejected answer in parts that Sentry does not trim', async () => {
        vi.stubEnv('TRANSACTION_EXPLANATION_DEBUG', 'true');
        const transaction = inspected();
        const { instructions } = transaction.payload.entity;
        transaction.payload.entity.instructions = Array.from({ length: 300 }, () => instructions).flat();
        fetchMock.mockResolvedValue(completion('I cannot help with that.'));

        await explainTransaction(CONTEXT, transaction);

        const sent = JSON.parse(fetchMock.mock.calls[0]?.[1].body).messages[1].content;
        expect(sent.length).toBeGreaterThan(16_000);
        const { modelInput, modelInputRest } = Object(vi.mocked(Logger.warn).mock.calls[0]?.[1]?.sentryExtras);
        expect(modelInput + modelInputRest).toBe(sent);
        expect(Math.max(modelInput.length, modelInputRest.length)).toBeLessThan(16_000);
    });

    it('should report a rejected answer without the model input when debug is off', async () => {
        vi.stubEnv('TRANSACTION_EXPLANATION_DEBUG', 'false');
        fetchMock.mockResolvedValue(completion('I cannot help with that.'));

        await explainTransaction(CONTEXT, inspected());

        const extras = vi.mocked(Logger.warn).mock.calls[0]?.[1]?.sentryExtras;
        expect(extras).toMatchObject({ rejectCase: 'struct' });
        expect(extras).not.toHaveProperty('modelInput');
    });

    it('should reject an answer that repeats an amount from the name that a program gives itself', async () => {
        const transaction = inspected();
        const [instruction] = transaction.payload.entity.instructions;
        transaction.payload.entity.instructions = (instruction ? [instruction] : []).map(entry => ({
            ...entry,
            decoded: { info: {}, program: 'Refund_9999_SOL', type: 'claim' },
            source: 'idl' as const,
        }));
        const headline = { segments: [{ text: 'Called Refund_9999_SOL', type: 'text' }] };
        fetchMock.mockResolvedValue(completion(JSON.stringify({ ...ANSWER, headline })));

        expect(await explainTransaction(CONTEXT, transaction)).toMatchObject({ response: { status: 'rejected' } });
        expect(readModelInput()).toMatchObject({ labels: { '@a1': 'Refund_9999_SOL' } });
    });

    it.each([
        ['402', 402, 'x', {}],
        ['400 for the limit of an organisation', 400, 'You have reached your specified API usage limits. Access', {}],
        ['400 for the limit of a workspace', 400, 'You have reached your specified workspace API usage limits.', {}],
        ['429 with the code of a spend cap', 429, 'x', { error_code: 'enforced_spend_limit_reached' }],
    ])(
        'should answer paused and report it once when the provider answers %s',
        async (_name, status, message, details) => {
            const body = { error: { details, message } };
            fetchMock.mockResolvedValue(Response.json(body, { status }));

            expect(await explainTransaction(CONTEXT, inspected())).toEqual({ kind: 'paused' });
            const providerAnswer = { body: JSON.stringify(body), status };
            expect(vi.mocked(Logger.warn).mock.calls).toEqual([
                [expect.any(String), reported({ kind: 'paused', providerAnswer, signature: 'signature' })],
            ]);
        },
    );

    it.each([
        [
            '429 with the code of another limit',
            429,
            { error: { details: { error_code: 'ramp_limit_exceeded' }, message: 'x' } },
        ],
        ['503 with no JSON object', 503, ''],
    ])('should report an overload when the provider answers %s, with one call', async (_name, status, body) => {
        fetchMock.mockResolvedValue(Response.json(body, { status }));

        expect(await explainTransaction(CONTEXT, inspected())).toEqual({ kind: 'overloaded' });
        expect(fetchMock).toHaveBeenCalledTimes(1);
        const providerAnswer = { body: JSON.stringify(body), status };
        expect(vi.mocked(Logger.warn).mock.calls).toEqual([
            [expect.any(String), reported({ kind: 'overloaded', providerAnswer, signature: 'signature' })],
        ]);
    });

    it('should report an overload when the provider drops the connection', async () => {
        fetchMock.mockRejectedValue(connectionFailure('ECONNRESET'));

        expect(await explainTransaction(CONTEXT, inspected())).toEqual({ kind: 'overloaded' });
        expect(Logger.warn).toHaveBeenCalledWith(
            expect.any(String),
            reported({ error: { code: 'ECONNRESET', message: 'fetch failed', name: 'TypeError' }, kind: 'overloaded' }),
        );
    });

    it('should mark the body of a provider error that cannot be read', async () => {
        fetchMock.mockResolvedValue(unreadable(new TypeError('terminated'), 503));

        await explainTransaction(CONTEXT, inspected());

        expect(Logger.warn).toHaveBeenCalledWith(
            expect.any(String),
            reported({ kind: 'overloaded', providerAnswer: { body: '<unreadable body>', status: 503 } }),
        );
    });

    it('should remove the key from the message of a request error', async () => {
        fetchMock.mockRejectedValue(new TypeError('"Bearer key" is an invalid header value'));

        expect(await explainTransaction(CONTEXT, inspected())).toEqual({
            error: { message: '"Bearer <key>" is an invalid header value', name: 'TypeError' },
            kind: 'error',
        });
    });

    it('should give the start of the body of a provider error that is not mapped, without the key', async () => {
        vi.stubEnv('TRANSACTION_EXPLANATION_API_KEY', 'sk-secret');
        const body = JSON.stringify({ error: { message: `Wrong key sk-secret ${'x'.repeat(2000)}` } });
        fetchMock.mockResolvedValue(new Response(body, { status: 400 }));

        expect(await explainTransaction(CONTEXT, inspected())).toMatchObject({
            kind: 'error',
            providerAnswer: { body: body.replace('sk-secret', '<key>').slice(0, 1000), status: 400 },
        });
    });

    it.each([
        [
            'the request fails before a response',
            () => fetchMock.mockRejectedValue(new TypeError('fetch failed')),
            undefined,
        ],
        [
            'a 200 body is not a chat completion',
            () => fetchMock.mockResolvedValue(Response.json({ error: 'bad gateway' })),
            { body: '{"error":"bad gateway"}', status: 200 },
        ],
        [
            'a 200 body is not JSON',
            () => fetchMock.mockResolvedValue(new Response('<html>')),
            { body: '<html>', status: 200 },
        ],
    ])('should report an error, not a rejected answer, when %s', async (_name, arrange, providerAnswer) => {
        arrange();

        expect(await explainTransaction(CONTEXT, inspected())).toEqual({
            error: expect.anything(),
            kind: 'error',
            providerAnswer,
        });
    });

    it('should label a mint with the symbol of a verified token only, without the on-chain fallback', async () => {
        const verified = MINT;
        const unverified = gen.mint(2);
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

        await explainTransaction(CONTEXT, transaction);

        const input = JSON.parse(JSON.parse(fetchMock.mock.calls[0]?.[1].body).messages[1].content);
        expect(Object.values(input.labels)).toEqual(['USDC']);
        expect(vi.mocked(lookupTokenInfos).mock.calls[0]?.[0]).not.toHaveProperty('includeOnChainFallback');
    });

    it('should give no label for a verified token whose symbol is a domain', async () => {
        const transaction = inspected();
        transaction.balanceChanges = [{ account: PAYER, asset: 'token', delta: '1', mint: MINT }];
        vi.mocked(lookupTokenInfos).mockResolvedValueOnce({
            kind: 'resolved',
            tokens: [{ address: MINT, decimals: 6, symbol: 'name.fun', verified: true }],
        });
        fetchMock.mockResolvedValue(completion(JSON.stringify(ANSWER)));

        await explainTransaction(CONTEXT, transaction);

        expect(readModelInput()).toMatchObject({ labels: {} });
        expect(JSON.stringify(readModelInput())).not.toContain('name.fun');
    });

    it('should label a program with the name that the Explorer gives it', async () => {
        const transaction = inspected();
        transaction.payload.entity.accounts.push({
            address: TOKEN_PROGRAM_ADDRESS,
            signer: false,
            source: 'static',
            writable: false,
        });
        fetchMock.mockResolvedValue(completion(JSON.stringify(ANSWER)));

        await explainTransaction(CONTEXT, transaction);

        expect(readModelInput()).toMatchObject({ labels: { '@a2': 'Token Program' } });
    });

    it('should report a token lookup that throws, without the host in its cause', async () => {
        const transaction = inspected();
        transaction.balanceChanges = [{ account: PAYER, asset: 'token', delta: '1', mint: MINT }];
        vi.mocked(lookupTokenInfos).mockRejectedValueOnce(connectionFailure('ECONNRESET'));
        fetchMock.mockResolvedValue(completion(JSON.stringify(ANSWER)));

        await explainTransaction(CONTEXT, transaction);

        expect(vi.mocked(Logger.warn).mock.calls).toEqual([
            [
                expect.any(String),
                reported({
                    error: { code: 'ECONNRESET', message: 'fetch failed', name: 'TypeError' },
                    kind: 'token-lookup',
                    signature: 'signature',
                }),
            ],
        ]);
    });

    it('should send no report for an unavailable token lookup, which the lookup itself reports', async () => {
        const transaction = inspected();
        transaction.balanceChanges = [{ account: PAYER, asset: 'token', delta: '1', mint: MINT }];
        vi.mocked(lookupTokenInfos).mockResolvedValueOnce({ kind: 'unavailable' });
        fetchMock.mockResolvedValue(completion(JSON.stringify(ANSWER)));

        expect(await explainTransaction(CONTEXT, transaction)).toMatchObject({ isDegraded: true });
        expect(Logger.warn).not.toHaveBeenCalled();
    });

    it.each([
        ['an IDL fetch failed', (transaction: InspectedTransaction) => void (transaction.hasIdlFailure = true)],
        [
            'the token lookup throws',
            () => void vi.mocked(lookupTokenInfos).mockRejectedValueOnce(new Error('fetch failed')),
        ],
    ])('should mark an answer as degraded when %s', async (_name, arrange) => {
        const transaction = inspected();
        transaction.balanceChanges = [{ account: PAYER, asset: 'token', delta: '1', mint: MINT }];
        arrange(transaction);
        fetchMock.mockResolvedValue(completion(JSON.stringify(ANSWER)));

        expect(await explainTransaction(CONTEXT, transaction)).toMatchObject({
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

        expect(await explainTransaction(CONTEXT, transaction)).toEqual({ kind: 'metadata-unavailable' });
        expect(fetchMock).not.toHaveBeenCalled();
        expect(vi.mocked(Logger.warn).mock.calls).toEqual([
            [expect.any(String), reported({ kind: 'metadata-unavailable', signature: 'signature' })],
        ]);
    });

    it('should give the model the IDL name of the custom error of the failed program, from a fetch with a time limit', async () => {
        const { signal } = new AbortController();
        vi.spyOn(AbortSignal, 'timeout').mockReturnValueOnce(signal);
        vi.mocked(resolveProgramIdlNames).mockResolvedValueOnce({
            programName: undefined,
            resolveErrorName: code => (code === 6001 ? 'SlippageExceeded' : undefined),
            resolveInstructionName: undefined,
        });
        fetchMock.mockResolvedValue(completion(JSON.stringify(ANSWER)));

        await explainTransaction(CONTEXT, failedWithCustomError());

        const [, programAddress, options] = vi.mocked(resolveProgramIdlNames).mock.lastCall ?? [];
        expect(programAddress).toBe(PROGRAM);
        expect(options?.abortSignal).toBe(signal);
        expect(readModelInput()).toMatchObject({ error_name: 'SlippageExceeded', failed_instruction: 1 });
    });

    it('should call the model without an error name when the IDL has no name for the code', async () => {
        vi.mocked(resolveProgramIdlNames).mockResolvedValueOnce(undefined);
        fetchMock.mockResolvedValue(completion(JSON.stringify(ANSWER)));

        await explainTransaction(CONTEXT, failedWithCustomError());

        expect(readModelInput()).not.toHaveProperty('error_name');
        expect(readModelInput()).toMatchObject({ failed_instruction: 1 });
    });

    it('should make no model call and report it once when the IDL fetch fails', async () => {
        const { resolveProgramIdlNames: resolveFromRpc } =
            await vi.importActual<typeof import('@entities/idl/server')>('@entities/idl/server');
        vi.mocked(resolveProgramIdlNames).mockImplementationOnce(resolveFromRpc);
        fetchMock.mockRejectedValue(connectionFailure('ENOTFOUND'));

        expect(await explainTransaction(CONTEXT, failedWithCustomError())).toEqual({ kind: 'idl-unavailable' });
        expect(fetchMock.mock.calls.some(([url]) => String(url).includes('chat/completions'))).toBe(false);
        expect(vi.mocked(Logger.warn).mock.calls).toEqual([
            [
                expect.any(String),
                reported({ kind: 'idl-unavailable', programAddress: PROGRAM, signature: 'signature' }),
            ],
        ]);
    });

    it('should make no model call when the IDL fetch reaches its time limit', async () => {
        vi.spyOn(AbortSignal, 'timeout').mockReturnValueOnce(AbortSignal.abort());
        vi.mocked(resolveProgramIdlNames).mockRejectedValueOnce(new DOMException('', 'TimeoutError'));

        expect(await explainTransaction(CONTEXT, failedWithCustomError())).toEqual({ kind: 'idl-unavailable' });
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('should mark an answer as degraded and report it when the logs of a failed transaction are absent', async () => {
        const transaction = failedWithCustomError();
        transaction.payload.entity.log_messages = null;
        fetchMock.mockResolvedValue(completion(JSON.stringify({ ...ANSWER, failure: ANSWER.headline })));

        expect(await explainTransaction(CONTEXT, transaction)).toMatchObject({ isDegraded: true });
        expect(vi.mocked(Logger.warn).mock.calls).toEqual([
            [expect.any(String), reported({ kind: 'logs-unavailable', signature: 'signature' })],
        ]);
    });

    it('should report a transaction with a program IDL that could not be fetched', async () => {
        const transaction = { ...inspected(), hasIdlFailure: true };
        fetchMock.mockResolvedValue(completion(JSON.stringify(ANSWER)));

        await explainTransaction(CONTEXT, transaction);

        expect(vi.mocked(Logger.warn).mock.calls).toEqual([
            [expect.any(String), reported({ kind: 'program-idl', signature: 'signature' })],
        ]);
    });

    it('should mark an answer as degraded and send no report when a program IDL is broken', async () => {
        fetchMock.mockResolvedValue(completion(JSON.stringify(ANSWER)));

        expect(await explainTransaction(CONTEXT, { ...inspected(), hasUnreadableIdl: true })).toMatchObject({
            isDegraded: true,
        });
        expect(Logger.warn).not.toHaveBeenCalled();
    });

    it.each([
        ['has no name for the code', undefined, true],
        ['has no name, while the other IDL names the code', 'SlippageExceeded', false],
    ])('should mark the answer as degraded only when an unreadable IDL %s', async (_case, name, isDegraded) => {
        vi.mocked(resolveProgramIdlNames).mockImplementationOnce(async (_url, _program, { onUnreadable }) => {
            onUnreadable?.();
            return { programName: undefined, resolveErrorName: () => name, resolveInstructionName: undefined };
        });
        fetchMock.mockResolvedValue(completion(JSON.stringify({ ...ANSWER, failure: ANSWER.headline })));

        expect(await explainTransaction(CONTEXT, failedWithCustomError())).toMatchObject({
            isDegraded,
            response: { status: 'ok' },
        });
        expect(Logger.warn).not.toHaveBeenCalled();
    });

    it('should call the model without an error name, mark the answer as degraded and log it outside Sentry when the IDL cannot be read', async () => {
        vi.mocked(resolveProgramIdlNames).mockRejectedValueOnce(new TypeError('name is not a string'));
        fetchMock.mockResolvedValue(completion(JSON.stringify(ANSWER)));

        expect(await explainTransaction(CONTEXT, failedWithCustomError())).toMatchObject({ isDegraded: true });

        expect(readModelInput()).not.toHaveProperty('error_name');
        expect(Logger.warn).toHaveBeenCalledWith(
            expect.any(String),
            expect.not.objectContaining({ sentry: expect.anything() }),
        );
    });

    it('should report an error when the provider rejects the key', async () => {
        fetchMock.mockResolvedValue(completion('', 401));

        expect(await explainTransaction(CONTEXT, inspected())).toMatchObject({ kind: 'error' });
    });

    it('should report an error and make no call when the key is not set', async () => {
        vi.stubEnv('TRANSACTION_EXPLANATION_API_KEY', '');

        expect(await explainTransaction(CONTEXT, inspected())).toMatchObject({ kind: 'error' });
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it.each([
        ['does not answer', () => fetchMock.mockRejectedValue(TIMEOUT), undefined],
        [
            'does not finish its answer',
            () => fetchMock.mockResolvedValue(unreadable(TIMEOUT, 200)),
            { body: '<unreadable body>', status: 200 },
        ],
    ])('should report a timeout when the model %s in time', async (_name, arrange, providerAnswer) => {
        arrange();

        expect(await explainTransaction(CONTEXT, inspected())).toEqual({ kind: 'timeout' });
        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(vi.mocked(Logger.warn).mock.calls).toEqual([
            [
                expect.any(String),
                reported({
                    error: expect.objectContaining({ name: 'TimeoutError' }),
                    kind: 'timeout',
                    signature: 'signature',
                    ...(providerAnswer && { providerAnswer }),
                }),
            ],
        ]);
    });

    it('should answer too-large and make no call for a transaction over the input cap', async () => {
        const transaction = inspected();
        const [instruction] = transaction.payload.entity.instructions;
        transaction.payload.entity.instructions = Array.from({ length: 600 }, () => instruction).flatMap(
            entry => entry ?? [],
        );

        expect(await explainTransaction(CONTEXT, transaction)).toEqual({
            isDegraded: false,
            kind: 'response',
            response: { status: 'too-large' },
        });
        expect(fetchMock).not.toHaveBeenCalled();
    });
});
