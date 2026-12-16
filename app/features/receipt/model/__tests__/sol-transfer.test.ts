import {
    mockJitoOnlyTransferTransaction,
    mockMultipleTransfersTransaction,
    mockNoTransferTransaction,
    mockSingleTransferTransaction,
    mockZeroTransferTransaction,
    RECEIVER,
    RECEIVER_2,
    SENDER,
} from '@features/receipt/__fixtures__/transactions';
import { SYSTEM_PROGRAM_ADDRESS } from '@solana-program/system';
import { describe, expect, it } from 'vitest';

import { toReceiptSource } from '../receipt-source';
import { createSolTransferReceipt } from '../sol-transfer';

describe('createSolTransferReceipt', () => {
    describe('single transfer', () => {
        it('should return a receipt with correct sender, receiver, total, and fee', () => {
            const result = createSolTransferReceipt(toReceiptSource(mockSingleTransferTransaction));

            expect(result).toMatchObject({
                fee: 5000,
                receiver: RECEIVER.toBase58(),
                sender: SENDER.toBase58(),
                total: 300000000,
                type: 'sol',
            });
        });

        it('should return undefined transfers for a single instruction', () => {
            const result = createSolTransferReceipt(toReceiptSource(mockSingleTransferTransaction));

            expect(result?.transfers).toBeUndefined();
        });

        it('should return the block time as date', () => {
            const result = createSolTransferReceipt(toReceiptSource(mockSingleTransferTransaction));

            expect(result?.date).toBe(mockSingleTransferTransaction.blockTime);
        });
    });

    describe('multiple transfers', () => {
        it('should return a transfers array with one entry per instruction', () => {
            const result = createSolTransferReceipt(toReceiptSource(mockMultipleTransfersTransaction));

            expect(result?.transfers).toHaveLength(3);
        });

        it('should set total to the sum of all transfer amounts', () => {
            const result = createSolTransferReceipt(toReceiptSource(mockMultipleTransfersTransaction));

            // 80_000_000 + 50_000_000 + 10_000_000 = 140_000_000
            expect(result?.total).toBe(140000000);
        });

        it('should preserve each transfer receiver and sender', () => {
            const result = createSolTransferReceipt(toReceiptSource(mockMultipleTransfersTransaction));

            expect(result?.transfers).toEqual([
                {
                    receiver: RECEIVER.toBase58(),
                    sender: SENDER.toBase58(),
                    total: 80000000,
                },
                {
                    receiver: RECEIVER_2.toBase58(),
                    sender: SENDER.toBase58(),
                    total: 50000000,
                },
                {
                    receiver: RECEIVER.toBase58(),
                    sender: SENDER.toBase58(),
                    total: 10000000,
                },
            ]);
        });

        it('should use the first instruction sender and receiver on the receipt root', () => {
            const result = createSolTransferReceipt(toReceiptSource(mockMultipleTransfersTransaction));

            expect(result?.sender).toBe(SENDER.toBase58());
            expect(result?.receiver).toBe(RECEIVER.toBase58());
        });
    });

    describe('returns undefined', () => {
        it('should return undefined when there are no SOL transfer instructions', () => {
            const result = createSolTransferReceipt(toReceiptSource(mockNoTransferTransaction));

            expect(result).toBeUndefined();
        });

        it('should return undefined when the transfer amount is zero', () => {
            const result = createSolTransferReceipt(toReceiptSource(mockZeroTransferTransaction));

            expect(result).toBeUndefined();
        });

        it('should return undefined when the only transfer is to a Jito tip account', () => {
            const result = createSolTransferReceipt(toReceiptSource(mockJitoOnlyTransferTransaction));

            expect(result).toBeUndefined();
        });

        it('should return undefined when the transfer destination is not an address', () => {
            const transfer = {
                parsed: {
                    info: { destination: 'not-an-address', lamports: 300000000, source: SENDER.toBase58() },
                    type: 'transfer',
                },
                programAddress: SYSTEM_PROGRAM_ADDRESS,
            };

            const result = createSolTransferReceipt({
                ...toReceiptSource(mockSingleTransferTransaction),
                instructions: [transfer],
            });

            expect(result).toBeUndefined();
        });
    });
});
