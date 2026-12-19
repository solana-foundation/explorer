import { gen } from '@__fixtures__/gen';
import { SIGNATURE_SCHEME } from '@explorer/parsers/transaction';
import {
    getBase58Encoder,
    getCompiledTransactionMessageDecoder,
    getCompiledTransactionMessageEncoder,
    getTransactionDecoder,
    getTransactionEncoder,
    type Transaction,
} from '@solana/kit';
import { VersionedMessage } from '@solana/web3.js';
import { SYSTEM_PROGRAM_ADDRESS } from '@solana-program/system';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { stubRpcFetch } from '@/app/__tests__/rpc-fetch';
import { toBase64 } from '@/app/shared/lib/bytes';
import { Logger } from '@/app/shared/lib/logger';

import {
    createV0LookupTableTransactionBytes,
    createV1TransactionBytes,
    createV2MessageBytes,
    createV2TransactionBytes,
    createWeb3TransactionBytes,
    FEE_PAYER,
    PROGRAM,
    RECIPIENT,
    V2_INDEX_KEY,
    V2_TRANSACTION_ID,
} from '../../__fixtures__/wire-transactions';
import { fetchRawTransaction } from '../fetch-raw-transaction';

// The global setup stubs `createSolanaRpc` so no test reaches the network; these tests exercise the
// real client against a stubbed `fetch` instead.
vi.unmock('@solana/kit');

const URL = 'https://mock.rpc';
const SIGNATURE = gen.signature(1);

const { fetchMock, respondWith, requestBody } = stubRpcFetch();

function transactionResult(bytes: Uint8Array, meta: unknown = null, version: unknown = 1) {
    return { blockTime: 1_778_761_079, meta, slot: 372_654_321, transaction: [toBase64(bytes), 'base64'], version };
}

afterEach(() => vi.restoreAllMocks());

describe('fetchRawTransaction', () => {
    it('should ask for base64 bytes at the newest version Explorer renders', async () => {
        respondWith(transactionResult(createV1TransactionBytes({})));

        await fetchRawTransaction(URL, SIGNATURE, { commitment: 'confirmed' });

        expect(requestBody().params).toEqual([
            SIGNATURE,
            { commitment: 'confirmed', encoding: 'base64', maxSupportedTransactionVersion: 2 },
        ]);
    });

    it('should reject the request when the caller aborts it', async () => {
        const controller = new AbortController();
        fetchMock.mockImplementationOnce(
            (_url: string, init: RequestInit) =>
                new Promise((_resolve, reject) => {
                    init.signal?.addEventListener('abort', () => reject(new Error('The operation was aborted')));
                }),
        );

        const pending = fetchRawTransaction(URL, SIGNATURE, { abortSignal: controller.signal });
        controller.abort();

        await expect(pending).rejects.toThrow();
    });

    it('should request the confirmed commitment by default', async () => {
        respondWith(transactionResult(createV1TransactionBytes({})));

        await fetchRawTransaction(URL, SIGNATURE);

        expect(requestBody().params[1].commitment).toBe('confirmed');
    });

    it('should return the block time from the response', async () => {
        respondWith(transactionResult(createV1TransactionBytes({})));

        const raw = await fetchRawTransaction(URL, SIGNATURE);

        expect(raw?.blockTime).toBe(1_778_761_079);
    });

    it('should leave a missing block time absent rather than defaulting it', async () => {
        respondWith({ ...transactionResult(createV1TransactionBytes({})), blockTime: null });

        const raw = await fetchRawTransaction(URL, SIGNATURE);

        expect(raw?.blockTime).toBeUndefined();
    });

    it('should return null when the RPC does not hold the transaction', async () => {
        respondWith(null);

        await expect(fetchRawTransaction(URL, SIGNATURE)).resolves.toBeNull();
    });

    it('should send a v2 transaction ID as its index key', async () => {
        respondWith(null);

        await fetchRawTransaction(URL, V2_TRANSACTION_ID);

        expect(requestBody().params[0]).toBe(V2_INDEX_KEY);
    });

    it('should expose the message bytes of a v1 transaction', async () => {
        const bytes = createV1TransactionBytes({});
        respondWith(transactionResult(bytes));

        const raw = await fetchRawTransaction(URL, SIGNATURE);

        expect(bytes.subarray(0, raw?.messageBytes.length)).toEqual(raw?.messageBytes);
    });

    it.each(['legacy' as const, 0 as const, 1 as const])(
        'should decode a %s transaction into the web3.js views the inspector renders',
        async version => {
            const bytes = version === 1 ? createV1TransactionBytes({}) : createWeb3TransactionBytes(version);
            respondWith(transactionResult(bytes, null, version));

            const raw = await fetchRawTransaction(URL, SIGNATURE);

            expect(raw?.message.version).toBe(version);
            expect(raw?.message.staticAccountKeys[0]?.toBase58()).toBe(FEE_PAYER);
            expect(raw?.transaction.instructions).toHaveLength(1);
        },
    );

    it('should decode the program, accounts and data of a v1 instruction for the Raw view', async () => {
        respondWith(transactionResult(createV1TransactionBytes({})));

        const raw = await fetchRawTransaction(URL, SIGNATURE);
        const [instruction] = raw?.transaction.instructions ?? [];

        expect(instruction?.programId.toBase58()).toBe(PROGRAM);
        expect(
            instruction?.keys.map(({ isSigner, isWritable, pubkey }) => ({
                isSigner,
                isWritable,
                pubkey: pubkey.toBase58(),
            })),
        ).toEqual([{ isSigner: false, isWritable: true, pubkey: RECIPIENT }]);
        expect(Uint8Array.from(instruction?.data ?? [])).toEqual(new Uint8Array([1]));
    });

    it('should decode a v1 transaction whose response reports empty loaded addresses', async () => {
        respondWith(
            transactionResult(createV1TransactionBytes({}), {
                loadedAddresses: { readonly: [], writable: [] },
                postBalances: [],
                preBalances: [],
            }),
        );

        const raw = await fetchRawTransaction(URL, SIGNATURE);

        expect(raw?.transaction.instructions).toHaveLength(1);
    });

    it.each(['legacy' as const, 0 as const, 1 as const])(
        'should report the wire size of a %s transaction, signatures included',
        async version => {
            const bytes = version === 1 ? createV1TransactionBytes({}) : createWeb3TransactionBytes(version);
            respondWith(transactionResult(bytes, null, version));

            const raw = await fetchRawTransaction(URL, SIGNATURE);

            // The whole payload, not just the message — that is what the size limit applies to.
            expect(raw?.serializedSize).toBe(bytes.length);
            expect(raw?.serializedSize).toBeGreaterThan(raw?.messageBytes.length ?? 0);
        },
    );

    it('should parse a v2 transaction and keep its 0x82 message bytes', async () => {
        respondWith(transactionResult(createV2TransactionBytes(SIGNATURE_SCHEME.mlDsa44), null, 2));

        const raw = await fetchRawTransaction(URL, V2_TRANSACTION_ID);

        expect(raw?.parsedTransaction).toMatchObject({ transactionId: V2_TRANSACTION_ID, version: 2 });
        expect(raw?.messageBytes).toEqual(createV2MessageBytes());
    });

    it.each([SIGNATURE_SCHEME.ed25519, SIGNATURE_SCHEME.mlDsa44])(
        'should report the wire size of a v2 transaction with an %s signer',
        async scheme => {
            const bytes = createV2TransactionBytes(scheme);
            respondWith(transactionResult(bytes, null, 2));

            const raw = await fetchRawTransaction(URL, V2_TRANSACTION_ID);

            expect(raw?.serializedSize).toBe(bytes.length);
        },
    );

    it('should decode the raw instructions of a v2 transaction', async () => {
        respondWith(transactionResult(createV2TransactionBytes(SIGNATURE_SCHEME.ed25519), null, 2));

        const raw = await fetchRawTransaction(URL, V2_TRANSACTION_ID);
        const [instruction] = raw?.transaction.instructions ?? [];

        expect(instruction?.programId.toBytes()).toEqual(new Uint8Array(32).fill(3));
        expect(instruction?.keys.map(({ pubkey }) => pubkey.toBytes())).toEqual([
            new Uint8Array(32).fill(1),
            new Uint8Array(32).fill(2),
        ]);
        expect(new Uint8Array(instruction?.data ?? [])).toEqual(new Uint8Array([1, 2, 3]));
    });

    it.each(['legacy' as const, 0 as const])(
        'should parse a %s transaction with the signatures from the wire',
        async version => {
            const bytes = createWeb3TransactionBytes(version);
            bytes.set(getBase58Encoder().encode(SIGNATURE), 1);
            respondWith(transactionResult(bytes, null, version));

            const raw = await fetchRawTransaction(URL, SIGNATURE);

            expect(raw?.parsedTransaction).toMatchObject({
                signatures: [{ scheme: SIGNATURE_SCHEME.ed25519, signature: SIGNATURE }],
                version,
            });
            expect(raw?.parsedTransaction.instructions.map(ix => ix.programAddress)).toEqual([SYSTEM_PROGRAM_ADDRESS]);
        },
    );

    it('should resolve v0 lookup table accounts from the loaded addresses', async () => {
        respondWith(
            transactionResult(
                createV0LookupTableTransactionBytes(),
                { loadedAddresses: { readonly: [], writable: [RECIPIENT] }, postBalances: [], preBalances: [] },
                0,
            ),
        );

        const raw = await fetchRawTransaction(URL, SIGNATURE);

        expect(raw?.parsedTransaction.version).toBe(0);
        expect(raw?.parsedTransaction.accounts).toContainEqual(
            expect.objectContaining({ address: RECIPIENT, source: 'lookupTable', writable: true }),
        );
    });

    it('should parse the resource limits from a v1 message', async () => {
        respondWith(
            transactionResult(createV1TransactionBytes({ computeUnitLimit: 8442, priorityFeeLamports: 10_000n })),
        );

        const raw = await fetchRawTransaction(URL, SIGNATURE);

        expect(raw?.parsedTransaction).toMatchObject({
            config: { computeUnitLimit: 8442, priorityFeeLamports: 10_000n },
            signatures: [undefined],
            version: 1,
        });
    });

    it('should reject when the package rejects the message', async () => {
        respondWith(transactionResult(withUnknownConfigMaskBit(createV1TransactionBytes({}))));

        await expect(fetchRawTransaction(URL, SIGNATURE)).rejects.toThrow('Invalid transaction config mask: 32.');
    });

    it('should report to Sentry from the browser and reject when web3.js cannot decode a message the parser accepts', async () => {
        const decodeError = new Error('web3.js rejected the message');
        vi.spyOn(VersionedMessage, 'deserialize').mockImplementation(() => {
            throw decodeError;
        });
        const logError = vi.spyOn(Logger, 'error').mockImplementation(() => {});
        respondWith(transactionResult(createV1TransactionBytes({})));

        await expect(fetchRawTransaction(URL, SIGNATURE)).rejects.toBe(decodeError);
        expect(logError).toHaveBeenCalledWith(expect.objectContaining({ cause: decodeError }), {
            sentry: 'always',
            sentryExtras: { signature: SIGNATURE },
        });
    });

    it('should leave an unsigned signer slot undefined so it is not reported as an invalid signature', async () => {
        respondWith(transactionResult(createV1TransactionBytes({})));

        const raw = await fetchRawTransaction(URL, SIGNATURE);

        expect(raw?.parsedTransaction.signatures).toEqual([undefined]);
    });

    it('should narrow the balances and inner instructions the inspector reads', async () => {
        respondWith(
            transactionResult(
                createWeb3TransactionBytes('legacy'),
                {
                    innerInstructions: [
                        { index: 0, instructions: [{ accounts: [1, 2], data: '3Bxs4', programIdIndex: 3 }] },
                    ],
                    loadedAddresses: { readonly: [RECIPIENT], writable: [FEE_PAYER] },
                    postBalances: [900_000_000, 100_000_000],
                    preBalances: [1_000_000_000, 0],
                },
                'legacy',
            ),
        );

        const raw = await fetchRawTransaction(URL, SIGNATURE);

        expect(raw?.meta?.preBalances).toEqual([1_000_000_000, 0]);
        expect(raw?.meta?.postBalances).toEqual([900_000_000, 100_000_000]);
        expect(raw?.meta?.innerInstructions).toEqual([
            { index: 0, instructions: [{ accounts: [1, 2], data: '3Bxs4', programIdIndex: 3 }] },
        ]);
    });

    it('should return the loaded addresses from the transaction meta', async () => {
        respondWith(
            transactionResult(
                createWeb3TransactionBytes('legacy'),
                {
                    loadedAddresses: { readonly: [RECIPIENT], writable: [FEE_PAYER] },
                    postBalances: [],
                    preBalances: [],
                },
                'legacy',
            ),
        );

        const raw = await fetchRawTransaction(URL, SIGNATURE);

        expect(raw?.meta?.loadedAddresses).toEqual({ readonly: [RECIPIENT], writable: [FEE_PAYER] });
    });

    it('should return the slot from the RPC response', async () => {
        respondWith(transactionResult(createWeb3TransactionBytes('legacy'), null, 'legacy'));

        const raw = await fetchRawTransaction(URL, SIGNATURE);

        expect(raw?.slot).toBe(372_654_321);
    });

    it('should reject when the RPC call fails, so the provider can report the failure', async () => {
        fetchMock.mockResolvedValueOnce({
            headers: new Headers(),
            ok: false,
            status: 429,
            statusText: 'Too Many Requests',
        });

        await expect(fetchRawTransaction(URL, SIGNATURE)).rejects.toThrow();
    });
});

const UNKNOWN_CONFIG_MASK_BIT = 1 << 5;

function withUnknownConfigMaskBit(bytes: Uint8Array): Uint8Array {
    const transaction = getTransactionDecoder().decode(bytes);
    const message = getCompiledTransactionMessageDecoder().decode(transaction.messageBytes);
    if (message.version !== 1) throw new Error('Expected a v1 message');
    const messageBytes = getCompiledTransactionMessageEncoder().encode({
        ...message,
        configMask: UNKNOWN_CONFIG_MASK_BIT,
    });
    return new Uint8Array(
        getTransactionEncoder().encode({ ...transaction, messageBytes: messageBytes as Transaction['messageBytes'] }),
    );
}
