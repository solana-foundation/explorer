import { getBase58Decoder } from '@solana/kit';
import { type ParsedTransaction, PublicKey } from '@solana/web3.js';
import { LEGACY_MEMO_PROGRAM_ADDRESS_V1, MEMO_PROGRAM_ADDRESS } from '@solana-program/memo';
import { SYSTEM_PROGRAM_ADDRESS } from '@solana-program/system';

import { getTransactionMemos, memoLabel, parseRpcMemo, type RpcMemo, toMemoDisplayText } from '../memo-text';

describe('parseRpcMemo', () => {
    it('should return no memos for a row without one', () => {
        expect(parseRpcMemo(null)).toEqual([]);
        expect(parseRpcMemo(undefined)).toEqual([]);
        expect(parseRpcMemo('')).toEqual([]);
    });

    it('should remove the byte length prefix', () => {
        expect(parseRpcMemo('[46] PAYOUT-EX-d19bd6ad-e9fd-4117-8b2b-986314b93118')).toEqual([
            text('PAYOUT-EX-d19bd6ad-e9fd-4117-8b2b-986314b93118'),
        ]);
    });

    it('should keep the memo text as written on chain', () => {
        expect(parseRpcMemo('[25] \u0015\u0000\u0000\u0000MyFarm withdrawal 958')).toEqual([
            text('\u0015\u0000\u0000\u0000MyFarm withdrawal 958'),
        ]);
    });

    it('should split the memos the RPC joined', () => {
        const field =
            '[66] 0xe3c344f7b37cd46c5364fa3836ebd14c6aadb068eaa5c7055a7e3775d5e0e198; [66] 0x1796903591fc8ae719b4e63cdafcf2ac82cc8d4918c30e078adf45a980cfe17b';

        expect(parseRpcMemo(field)).toEqual([
            text('0xe3c344f7b37cd46c5364fa3836ebd14c6aadb068eaa5c7055a7e3775d5e0e198'),
            text('0x1796903591fc8ae719b4e63cdafcf2ac82cc8d4918c30e078adf45a980cfe17b'),
        ]);
    });

    it('should count the byte length in UTF-8 bytes', () => {
        expect(parseRpcMemo('[21] gm \uD83D\uDC68\u200D\uD83D\uDC69\u200D\uD83D\uDC67; [2] ok')).toEqual([
            text('gm \uD83D\uDC68\u200D\uD83D\uDC69\u200D\uD83D\uDC67'),
            text('ok'),
        ]);
        expect(parseRpcMemo('[6] \uFEFFabc; [2] ok')).toEqual([text('\uFEFFabc'), text('ok')]);
    });

    it('should keep a separator and a byte length prefix that the memo text contains', () => {
        expect(parseRpcMemo('[22] order 42; paid in full')).toEqual([text('order 42; paid in full')]);
        expect(parseRpcMemo('[13] pay 5; [2] ok')).toEqual([text('pay 5; [2] ok')]);
    });

    it('should drop an entry that has no visible text', () => {
        expect(parseRpcMemo('[2] \u0000\u0000; [3]    ; [2] ok')).toEqual([text('ok')]);
    });

    it('should mark an entry the RPC could not decode as not UTF-8 and keep the order', () => {
        expect(parseRpcMemo('[18] explorer-review ok; [4] (unparseable)')).toEqual([
            text('explorer-review ok'),
            { type: 'notUtf8' },
        ]);
    });

    it('should keep memo text that equals (unparseable)', () => {
        expect(parseRpcMemo('[13] (unparseable); [2] ok')).toEqual([text('(unparseable)'), text('ok')]);
    });

    it('should read (unparseable) before a byte length cut that ends at a later separator', () => {
        expect(parseRpcMemo('[32] (unparseable); [12] abcdefghijkl; [2] ok')).toEqual([
            { type: 'notUtf8' },
            text('abcdefghijkl'),
            text('ok'),
        ]);
    });

    it('should keep memo text that starts with (unparseable) when the byte length covers the rest of the field', () => {
        expect(parseRpcMemo('[21] (unparseable); [2] ok')).toEqual([text('(unparseable); [2] ok')]);
    });

    it('should keep memo text that starts with (unparseable) when no byte length prefix follows', () => {
        expect(parseRpcMemo('[17] (unparseable); hi')).toEqual([text('(unparseable); hi')]);
    });

    it('should show a field that does not match its byte lengths as one memo', () => {
        expect(parseRpcMemo('order 42')).toEqual([text('order 42')]);
        expect(parseRpcMemo('[5] a; [1] b')).toEqual([text('a; [1] b')]);
    });
});

describe('getTransactionMemos', () => {
    it('should read the top-level memos of every memo program in order', () => {
        const memos = getTransactionMemos(
            transaction([
                parsedMemo(LEGACY_MEMO_PROGRAM_ADDRESS_V1, 'first'),
                transfer(),
                parsedMemo(MEMO_PROGRAM_ADDRESS, 'second'),
            ]),
        );

        expect(memos).toEqual(['first', 'second']);
    });

    it('should keep each memo as written on chain and skip a blank one', () => {
        const memos = getTransactionMemos(
            transaction([
                parsedMemo(LEGACY_MEMO_PROGRAM_ADDRESS_V1, '   '),
                parsedMemo(LEGACY_MEMO_PROGRAM_ADDRESS_V1, '\u0015\u0000\u0000\u0000MyFarm withdrawal 958'),
            ]),
        );

        expect(memos).toEqual(['\u0015\u0000\u0000\u0000MyFarm withdrawal 958']);
    });

    it('should skip a string payload of another program', () => {
        expect(getTransactionMemos(transaction([parsedMemo(SYSTEM_PROGRAM_ADDRESS, 'gm')]))).toEqual([]);
    });

    it('should skip a memo whose data the RPC left raw', () => {
        const raw = {
            accounts: [],
            data: getBase58Decoder().decode(new Uint8Array([0xff, 0xfe])),
            programId: new PublicKey(MEMO_PROGRAM_ADDRESS),
        };

        expect(getTransactionMemos(transaction([raw]))).toEqual([]);
    });
});

describe('toMemoDisplayText', () => {
    it('should remove control and bidi characters and keep line breaks and emoji', () => {
        expect(toMemoDisplayText('\u0015\u0000\u0000\u0000MyFarm withdrawal 958 ')).toBe('MyFarm withdrawal 958');
        expect(toMemoDisplayText('pay\u202Egnp.exe\nline two')).toBe('paygnp.exe\nline two');
        expect(toMemoDisplayText('a\u200Eb\u200Fc\u061Cd')).toBe('abcd');
        expect(toMemoDisplayText('gm \uD83D\uDC68\u200D\uD83D\uDC69\u200D\uD83D\uDC67')).toBe(
            'gm \uD83D\uDC68\u200D\uD83D\uDC69\u200D\uD83D\uDC67',
        );
    });
});

describe('memoLabel', () => {
    it('should number the memo labels only when a transaction has several', () => {
        expect(memoLabel(0, 1)).toBe('Memo');
        expect(memoLabel(0, 2)).toBe('Memo 1');
    });
});

function text(memo: string): RpcMemo {
    return { text: memo, type: 'text' };
}

function transaction(instructions: ParsedTransaction['message']['instructions']): ParsedTransaction {
    return { message: { accountKeys: [], instructions, recentBlockhash: '' }, signatures: [] };
}

function parsedMemo(programId: string, text: string) {
    return { parsed: text, program: 'spl-memo', programId: new PublicKey(programId) };
}

function transfer() {
    return {
        parsed: { info: { lamports: 1 }, type: 'transfer' },
        program: 'system',
        programId: new PublicKey(SYSTEM_PROGRAM_ADDRESS),
    };
}
