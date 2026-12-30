import { gen } from '@__fixtures__/gen';
import {
    buildInnerGroup,
    buildParsedTransaction,
    buildPartiallyDecodedIx,
    buildTokenTransferCheckedIx,
} from '@entities/transaction-data/__fixtures__/parsed-transactions';
import { TOKEN_PROGRAM_ADDRESS } from '@solana-program/token';
import { describe, expect, it } from 'vitest';

import { toTokenTransferSource } from '../token-transfer-source';

const SOURCE_ACCOUNT = gen.publicKey(1);
const DESTINATION_ACCOUNT = gen.publicKey(2);
const CUSTOM_PROGRAM = gen.publicKey(3);

const transferChecked = buildTokenTransferCheckedIx({
    amount: '2500',
    authority: gen.publicKey(4),
    decimals: 2,
    destinationTokenAccount: DESTINATION_ACCOUNT,
    mint: gen.publicKey(5),
    sourceTokenAccount: SOURCE_ACCOUNT,
});

describe('toTokenTransferSource', () => {
    it('should map a parsed instruction to its program address and the same parsed payload', () => {
        const source = toTokenTransferSource(buildParsedTransaction({ instructions: [transferChecked] }));

        expect(source.instructions).toEqual([
            { parsed: transferChecked.parsed, programAddress: TOKEN_PROGRAM_ADDRESS },
        ]);
    });

    it('should map an instruction without a parsed payload to its program address only', () => {
        const source = toTokenTransferSource(
            buildParsedTransaction({ instructions: [buildPartiallyDecodedIx({ programId: CUSTOM_PROGRAM })] }),
        );

        expect(source.instructions).toEqual([{ programAddress: CUSTOM_PROGRAM.toBase58() }]);
    });

    it('should keep inner instructions grouped under their top-level index', () => {
        const source = toTokenTransferSource(
            buildParsedTransaction({
                innerInstructions: [buildInnerGroup(0, [transferChecked])],
                instructions: [buildPartiallyDecodedIx({ programId: CUSTOM_PROGRAM })],
            }),
        );

        expect(source.innerInstructions).toEqual([
            { index: 0, instructions: [{ parsed: transferChecked.parsed, programAddress: TOKEN_PROGRAM_ADDRESS }] },
        ]);
    });

    it('should read the account addresses and the pre and post token balances', () => {
        const preTokenBalance = {
            accountIndex: 0,
            mint: gen.address(5),
            owner: gen.address(6),
            tokenAmount: { amount: 2500n, decimals: 2 },
        };
        const postTokenBalance = { ...preTokenBalance, accountIndex: 1, tokenAmount: { amount: 0n, decimals: 2 } };
        const transaction = buildParsedTransaction({
            accountKeys: [SOURCE_ACCOUNT, DESTINATION_ACCOUNT],
            instructions: [transferChecked],
            postTokenBalances: [postTokenBalance],
        });
        if (!transaction.meta) throw new Error('fixture has no meta');

        const source = toTokenTransferSource({
            ...transaction,
            meta: { ...transaction.meta, preTokenBalances: [preTokenBalance] },
        });

        expect(source).toMatchObject({
            accountAddresses: [SOURCE_ACCOUNT.toBase58(), DESTINATION_ACCOUNT.toBase58()],
            postTokenBalances: [postTokenBalance],
            preTokenBalances: [preTokenBalance],
        });
    });

    it('should return no inner instructions and no token balances when the transaction has no meta', () => {
        const source = toTokenTransferSource(buildParsedTransaction({ instructions: [transferChecked], meta: null }));

        expect(source).toMatchObject({ innerInstructions: [], postTokenBalances: [], preTokenBalances: [] });
    });
});
