import { createHash } from 'node:crypto';

import { resolveProgramIdlNames } from '@entities/idl/server';
import { lookupTokenInfos } from '@entities/token-info/server';
import type { InspectedTransaction } from '@explorer/entity-inspector';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { connectionFailure, reported } from '@/app/__tests__/rpc-errors';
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

const TIMEOUT = new DOMException('The operation timed out.', 'TimeoutError');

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

    it.each([
        ['402', 402, 'x', {}],
        ['400 for the limit of an organisation', 400, 'You have reached your specified API usage limits. Access', {}],
        ['400 for the limit of a workspace', 400, 'You have reached your specified workspace API usage limits.', {}],
        ['429 with the code of a spend cap', 429, 'x', { error_code: 'enforced_spend_limit_reached' }],
    ])(
        'should answer paused and report it once when the provider answers %s',
        async (_name, status, message, details) => {
            fetchMock.mockResolvedValue(Response.json({ error: { details, message } }, { status }));

            expect(await explainTransaction(inspected(), MODEL)).toEqual({
                isDegraded: false,
                kind: 'response',
                response: { status: 'paused' },
            });
            expect(vi.mocked(Logger.warn).mock.calls).toEqual([
                [expect.any(String), reported({ kind: 'paused', providerStatus: status, signature: 'signature' })],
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

        expect(await explainTransaction(inspected(), MODEL)).toEqual({ kind: 'overloaded' });
        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(vi.mocked(Logger.warn).mock.calls).toEqual([
            [expect.any(String), reported({ kind: 'overloaded', providerStatus: status, signature: 'signature' })],
        ]);
    });

    it('should give the start of the body of a provider error that is not mapped, without the key', async () => {
        vi.stubEnv('TRANSACTION_EXPLANATION_API_KEY', 'sk-secret');
        const body = `Wrong key sk-secret ${'x'.repeat(2000)}`;
        fetchMock.mockResolvedValue(new Response(body, { status: 400 }));

        expect(await explainTransaction(inspected(), MODEL)).toMatchObject({
            kind: 'error',
            providerAnswer: { body: `Wrong key <key> ${'x'.repeat(2000)}`.slice(0, 1000), status: 400 },
        });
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

    it('should give no label for a verified token whose symbol is a domain', async () => {
        const mint = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
        const transaction = inspected();
        transaction.balanceChanges = [{ account: PAYER, asset: 'token', delta: '1', mint }];
        vi.mocked(lookupTokenInfos).mockResolvedValueOnce({
            kind: 'resolved',
            tokens: [{ address: mint, decimals: 6, symbol: 'name.fun', verified: true }],
        });
        fetchMock.mockResolvedValue(completion(JSON.stringify(ANSWER)));

        await explainTransaction(transaction, MODEL);

        expect(readModelInput()).toMatchObject({ labels: {} });
        expect(JSON.stringify(readModelInput())).not.toContain('name.fun');
    });

    it('should label a program with the name that the Explorer gives it', async () => {
        const transaction = inspected();
        transaction.payload.entity.accounts.push({
            address: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',
            signer: false,
            source: 'static',
            writable: false,
        });
        fetchMock.mockResolvedValue(completion(JSON.stringify(ANSWER)));

        await explainTransaction(transaction, MODEL);

        expect(readModelInput()).toMatchObject({ labels: { '@a2': 'Token Program' } });
    });

    it('should report a token lookup that throws, without the host in its cause', async () => {
        const transaction = inspected();
        transaction.balanceChanges = [
            { account: PAYER, asset: 'token', delta: '1', mint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v' },
        ];
        vi.mocked(lookupTokenInfos).mockRejectedValueOnce(connectionFailure('ECONNRESET'));
        fetchMock.mockResolvedValue(completion(JSON.stringify(ANSWER)));

        await explainTransaction(transaction, MODEL);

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

    it('should make no model call and report it once when the IDL fetch fails', async () => {
        const { resolveProgramIdlNames: resolveFromRpc } =
            await vi.importActual<typeof import('@entities/idl/server')>('@entities/idl/server');
        vi.mocked(resolveProgramIdlNames).mockImplementationOnce(resolveFromRpc);
        fetchMock.mockRejectedValue(connectionFailure('ENOTFOUND'));

        expect(await explainTransaction(failedWithCustomError(), MODEL)).toEqual({ kind: 'idl-unavailable' });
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

        expect(await explainTransaction(failedWithCustomError(), MODEL)).toEqual({ kind: 'idl-unavailable' });
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('should call the model without an error name and report it when the IDL cannot be read', async () => {
        vi.mocked(resolveProgramIdlNames).mockRejectedValueOnce(new TypeError('name is not a string'));
        fetchMock.mockResolvedValue(completion(JSON.stringify(ANSWER)));

        await explainTransaction(failedWithCustomError(), MODEL);

        expect(readModelInput()).not.toHaveProperty('error_name');
        expect(Logger.warn).toHaveBeenCalledWith(
            expect.any(String),
            reported({ kind: 'idl-build', signature: 'signature' }),
        );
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

    it.each([
        ['does not answer', () => fetchMock.mockRejectedValue(TIMEOUT), undefined],
        [
            'does not finish its answer',
            () => fetchMock.mockResolvedValue(Object.assign(new Response(), { json: () => Promise.reject(TIMEOUT) })),
            200,
        ],
    ])('should report a timeout when the model %s in time', async (_name, arrange, providerStatus) => {
        arrange();

        expect(await explainTransaction(inspected(), MODEL)).toEqual({ kind: 'timeout' });
        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(vi.mocked(Logger.warn).mock.calls).toEqual([
            [expect.any(String), reported({ kind: 'timeout', providerStatus, signature: 'signature' })],
        ]);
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
