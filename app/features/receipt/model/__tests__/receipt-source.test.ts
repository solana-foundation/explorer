import { gen } from '@__fixtures__/gen';
import {
    buildInnerGroup,
    buildParsedTransaction,
    buildPartiallyDecodedIx,
    buildSolTransferIx,
} from '@entities/transaction-data/__fixtures__/parsed-transactions';
import { mockNoTransferTransaction } from '@features/receipt/__fixtures__/transactions';
import { SYSTEM_PROGRAM_ADDRESS } from '@solana-program/system';
import { describe, expect, it } from 'vitest';

import { toReceiptSource } from '../receipt-source';

const SENDER = gen.publicKey(1);
const RECEIVER = gen.publicKey(2);
const CUSTOM_PROGRAM = gen.publicKey(3);

const transfer = buildSolTransferIx({ destination: RECEIVER, lamports: 1000, source: SENDER });

describe('toReceiptSource', () => {
    it('should map a parsed instruction to its program address and the same parsed payload', () => {
        const source = toReceiptSource(buildParsedTransaction({ instructions: [transfer] }));

        expect(source.instructions).toEqual([{ parsed: transfer.parsed, programAddress: SYSTEM_PROGRAM_ADDRESS }]);
    });

    it('should map an instruction without a parsed payload to its program address only', () => {
        const source = toReceiptSource(
            buildParsedTransaction({ instructions: [buildPartiallyDecodedIx({ programId: CUSTOM_PROGRAM })] }),
        );

        expect(source.instructions).toEqual([{ programAddress: CUSTOM_PROGRAM.toBase58() }]);
    });

    it('should keep inner instructions grouped under their top-level index', () => {
        const source = toReceiptSource(
            buildParsedTransaction({
                innerInstructions: [buildInnerGroup(0, [transfer])],
                instructions: [buildPartiallyDecodedIx({ programId: CUSTOM_PROGRAM })],
            }),
        );

        expect(source.innerInstructions).toEqual([
            { index: 0, instructions: [{ parsed: transfer.parsed, programAddress: SYSTEM_PROGRAM_ADDRESS }] },
        ]);
    });

    it('should read the account addresses, block time, fee and post token balances', () => {
        const postTokenBalances = [
            { accountIndex: 1, mint: gen.address(4), owner: gen.address(5), tokenAmount: { amount: 7n, decimals: 2 } },
        ];
        const source = toReceiptSource(
            buildParsedTransaction({
                accountKeys: [SENDER, RECEIVER],
                blockTime: 1769070902,
                fee: 5000,
                instructions: [transfer],
                postTokenBalances,
            }),
        );

        expect(source).toMatchObject({
            accountAddresses: [SENDER.toBase58(), RECEIVER.toBase58()],
            blockTime: 1769070902,
            fee: 5000,
            postTokenBalances,
        });
    });

    it('should read the memo from the memo instruction', () => {
        expect(toReceiptSource(mockNoTransferTransaction).memo).toBe('Payment for invoice #123');
    });

    it('should return no inner instructions, fee or token balances when the transaction has no meta', () => {
        const source = toReceiptSource(buildParsedTransaction({ instructions: [transfer], meta: null }));

        expect(source).toMatchObject({ fee: undefined, innerInstructions: [], postTokenBalances: [] });
    });
});
