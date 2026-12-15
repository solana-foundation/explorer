import { gen } from '@__fixtures__/gen';
import type { SolTransferInstruction } from '@entities/transfer-instruction';
import {
    mockSingleTransferTransaction,
    mockUsdcJitoTransferTransaction,
} from '@features/receipt/__fixtures__/transactions';
import { PublicKey } from '@solana/web3.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { isJitoTransfer } from '../jito';
import { toReceiptSource } from '../receipt-source';

const JITO_TIP_ACCOUNT_IN_MOCK = '96gYZGLnJYVFmbjzopPSU6QiEV5fGqZNyN9nmNhvrZU5';

describe('isJitoTransfer', () => {
    beforeEach(() => {
        vi.stubEnv('NEXT_PUBLIC_RECEIPT_JITO_ACCOUNTS', '');
    });

    afterEach(() => {
        vi.unstubAllEnvs();
    });

    it('should return true for SOL transfer to a Jito tip account (default list)', () => {
        const instructions = toReceiptSource(mockUsdcJitoTransferTransaction).instructions;
        const jitoTipInstruction = instructions[1];
        assert.isDefined(jitoTipInstruction);
        expect(isJitoTransfer(jitoTipInstruction)).toBe(true);
    });

    it('should return false for SOL transfer to a non-Jito account', () => {
        const instructions = toReceiptSource(mockSingleTransferTransaction).instructions;
        const solTransferInstruction = instructions[0];
        assert.isDefined(solTransferInstruction);
        expect(isJitoTransfer(solTransferInstruction)).toBe(false);
    });

    it('should return false for non-SOL instruction', () => {
        const instructions = toReceiptSource(mockUsdcJitoTransferTransaction).instructions;
        const tokenTransferInstruction = instructions[0];
        assert.isDefined(tokenTransferInstruction);
        expect(isJitoTransfer(tokenTransferInstruction)).toBe(false);
    });

    it('should return false when parsed.info.destination is a PublicKey', () => {
        const instructions = toReceiptSource(mockUsdcJitoTransferTransaction).instructions;
        const jitoTipInstruction = instructions[1] as SolTransferInstruction;
        const instructionWithPublicKey = {
            ...jitoTipInstruction,
            parsed: {
                ...jitoTipInstruction.parsed,
                info: { ...jitoTipInstruction.parsed.info, destination: new PublicKey(JITO_TIP_ACCOUNT_IN_MOCK) },
            },
        };
        expect(isJitoTransfer(instructionWithPublicKey)).toBe(false);
    });

    describe('NEXT_PUBLIC_RECEIPT_JITO_ACCOUNTS env', () => {
        it.each([
            [
                'use custom list when NEXT_PUBLIC_RECEIPT_JITO_ACCOUNTS is set',
                `OtherAccount111,${JITO_TIP_ACCOUNT_IN_MOCK}`,
            ],
            ['trim whitespace from comma-separated values', `  ${JITO_TIP_ACCOUNT_IN_MOCK}  , other`],
        ])('should %s', (_, accounts) => {
            vi.stubEnv('NEXT_PUBLIC_RECEIPT_JITO_ACCOUNTS', accounts);
            const instructions = toReceiptSource(mockUsdcJitoTransferTransaction).instructions;
            const jitoTipInstruction = instructions[1];
            assert.isDefined(jitoTipInstruction);
            expect(isJitoTransfer(jitoTipInstruction)).toBe(true);
        });

        it('should return false for Jito tip instruction when custom list omits the destination', () => {
            vi.stubEnv('NEXT_PUBLIC_RECEIPT_JITO_ACCOUNTS', '3AVi9Tg9Uo68tJfuvoKvqKNWKkC5wPdSSdeBnizKZ6jT');
            const instructions = toReceiptSource(mockUsdcJitoTransferTransaction).instructions;
            const jitoTipInstruction = instructions[1];
            assert.isDefined(jitoTipInstruction);
            expect(isJitoTransfer(jitoTipInstruction)).toBe(false);
        });

        it('should return true when NEXT_PUBLIC_RECEIPT_JITO_ACCOUNTS adds a non-default account and instruction targets it', () => {
            const customAccount = gen.address(100);
            vi.stubEnv('NEXT_PUBLIC_RECEIPT_JITO_ACCOUNTS', customAccount);
            const instructions = toReceiptSource(mockUsdcJitoTransferTransaction).instructions;
            const jitoTipInstruction = instructions[1] as SolTransferInstruction;
            expect(isJitoTransfer(jitoTipInstruction)).toBe(false);
            const customInstruction = {
                ...jitoTipInstruction,
                parsed: {
                    ...jitoTipInstruction.parsed,
                    info: {
                        ...(jitoTipInstruction.parsed as { info: { destination?: string } }).info,
                        destination: customAccount,
                    },
                },
            };
            expect(isJitoTransfer(customInstruction)).toBe(true);
        });
    });
});
