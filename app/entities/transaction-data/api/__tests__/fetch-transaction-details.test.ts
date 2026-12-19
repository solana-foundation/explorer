import { gen } from '@__fixtures__/gen';
import { SystemProgram } from '@solana/web3.js';
import { describe, expect, it, vi } from 'vitest';

import { stubRpcFetch } from '@/app/__tests__/rpc-fetch';
import { V2_INDEX_KEY, V2_TRANSACTION_ID } from '@/app/entities/transaction-data/__fixtures__/wire-transactions';

import { fetchTransactionDetails } from '../fetch-transaction-details';

// The global setup stubs `createSolanaRpc` so no test reaches the network; these tests exercise the
// real client against a stubbed `fetch` instead.
vi.unmock('@solana/kit');

const URL = 'https://mock.rpc';
const SIGNATURE = gen.signature(1);
const FEE_PAYER = gen.address(1);
const SYSTEM_PROGRAM = SystemProgram.programId.toBase58();

const { fetchMock, respondWith, requestBody } = stubRpcFetch();

function parsedTransactionResult(version: 'legacy' | 0 | 1) {
    return {
        blockTime: 1_778_761_079,
        meta: {
            computeUnitsConsumed: 8442,
            err: null,
            fee: 5000,
            logMessages: [`Program ${SYSTEM_PROGRAM} invoke [1]`],
            postBalances: [900_000_000],
            preBalances: [1_000_000_000],
        },
        slot: 372_654_321,
        transaction: {
            message: {
                accountKeys: [{ pubkey: FEE_PAYER, signer: true, source: 'transaction', writable: true }],
                instructions: [
                    {
                        parsed: { info: { lamports: 100_000_000 }, type: 'transfer' },
                        program: 'system',
                        programId: SYSTEM_PROGRAM,
                    },
                ],
                recentBlockhash: gen.blockhash(),
            },
            signatures: [SIGNATURE],
        },
        version,
    };
}

describe('fetchTransactionDetails', () => {
    it('should ask for parsed data at the newest version Explorer renders', async () => {
        respondWith(parsedTransactionResult(0));

        await fetchTransactionDetails(URL, SIGNATURE);

        expect(requestBody().params).toEqual([
            SIGNATURE,
            { commitment: 'confirmed', encoding: 'jsonParsed', maxSupportedTransactionVersion: 2 },
        ]);
    });

    it('should send a v2 transaction ID as its index key', async () => {
        respondWith(null);

        await fetchTransactionDetails(URL, V2_TRANSACTION_ID);

        expect(requestBody().params[0]).toBe(V2_INDEX_KEY);
    });

    it('should return null when the RPC does not hold the transaction', async () => {
        respondWith(null);

        await expect(fetchTransactionDetails(URL, SIGNATURE)).resolves.toBeNull();
    });

    it.each(['legacy' as const, 0 as const, 1 as const])(
        'should adapt a %s transaction into the web3.js shape consumers read',
        async version => {
            respondWith(parsedTransactionResult(version));

            const result = await fetchTransactionDetails(URL, SIGNATURE);

            expect(result?.version).toBe(version);
            expect(result?.slot).toBe(372_654_321);
            expect(result?.meta?.fee).toBe(5000);
            expect(result?.transaction.message.accountKeys[0]?.pubkey.toBase58()).toBe(FEE_PAYER);
        },
    );

    it('should read a v1 transaction in a single round trip', async () => {
        respondWith(parsedTransactionResult(1));

        await fetchTransactionDetails(URL, SIGNATURE);

        expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('should reject the request once the caller deadline fires', async () => {
        const controller = new AbortController();
        fetchMock.mockImplementationOnce(
            (_url: string, init: RequestInit) =>
                new Promise((_resolve, reject) => {
                    init.signal?.addEventListener('abort', () => reject(new Error('The operation was aborted')));
                }),
        );

        const pending = fetchTransactionDetails(URL, SIGNATURE, { abortSignal: controller.signal });
        controller.abort();

        await expect(pending).rejects.toThrow();
    });

    it('should reject when the RPC call fails, so the provider can report the failure', async () => {
        fetchMock.mockResolvedValueOnce({
            headers: new Headers(),
            ok: false,
            status: 429,
            statusText: 'Too Many Requests',
        });

        await expect(fetchTransactionDetails(URL, SIGNATURE)).rejects.toThrow();
    });
});
