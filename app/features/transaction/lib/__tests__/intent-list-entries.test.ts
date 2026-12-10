import { gen } from '@__fixtures__/gen';
import type { RawTransaction } from '@entities/transaction-data';
import { fromMessageBytes } from '@explorer/parsers/transaction';
import { FetchStatus } from '@providers/cache';
import {
    type ParsedInstruction,
    type ParsedTransaction,
    type PartiallyDecodedInstruction,
    type PublicKey,
    SystemProgram,
    type TransactionInstruction,
    TransactionMessage,
} from '@solana/web3.js';
import { assert, describe, expect, it } from 'vitest';

import { FEE_PAYER, MOCK_PARSED_TX, MOCK_RAW_TX, RECIPIENT, TOKEN_ACCOUNT } from '../../ui/__fixtures__/transaction';
import { toIntentListEntries } from '../intent-list-entries';

const RAW = MOCK_RAW_TX.data?.raw;
const PARSED_TX = MOCK_PARSED_TX.data?.transactionWithMeta?.transaction;
const SYSTEM_PROGRAM_ID = SystemProgram.programId.toBase58();

describe('toIntentListEntries', () => {
    it('should report loading when the raw transaction is not requested', () => {
        expect(
            toIntentListEntries({
                parsed: transactionWith([parsedIx(SystemProgram.programId)]),
                raw: { fetchStatus: undefined, tx: undefined },
            }),
        ).toEqual([{ ixFetchResult: { status: 'loading' }, programId: SYSTEM_PROGRAM_ID }]);
    });

    it('should report loading when the raw transaction is loading', () => {
        const [entry] = entriesFor(parsedIx(SystemProgram.programId), {
            fetchStatus: FetchStatus.Fetching,
            tx: undefined,
        });
        assert.isDefined(entry);

        expect(entry.ixFetchResult).toEqual({ status: 'loading' });
    });

    it('should report success with the raw instruction at the same index when the raw transaction is fetched', () => {
        const [entry] = entriesFor(parsedIx(SystemProgram.programId), {
            fetchStatus: FetchStatus.Fetched,
            tx: RAW,
        });
        assert.isDefined(entry);

        expect(entry.ixFetchResult).toMatchObject({
            instruction: { programAddress: SYSTEM_PROGRAM_ID },
            status: 'success',
        });
    });

    it('should give each row the raw instruction at its own position', () => {
        const entries = toIntentListEntries({
            parsed: transactionWith([parsedIx(SystemProgram.programId), parsedIx(SystemProgram.programId)]),
            raw: { fetchStatus: FetchStatus.Fetched, tx: rawWith([transferIx(1), transferIx(2)]) },
        });

        expect(entries.map(({ ixFetchResult }) => ixFetchResult)).toEqual([
            expect.objectContaining({ instruction: expect.objectContaining({ data: transferData(1) }) }),
            expect.objectContaining({ instruction: expect.objectContaining({ data: transferData(2) }) }),
        ]);
    });

    it('should report failed when the raw instruction at the same index belongs to another program', () => {
        const [entry] = entriesFor(parsedIx(TOKEN_ACCOUNT), { fetchStatus: FetchStatus.Fetched, tx: RAW });
        assert.isDefined(entry);

        expect(entry.ixFetchResult).toEqual({ status: 'failed' });
    });

    it('should report failed when the raw fetch fails', () => {
        const [entry] = entriesFor(parsedIx(SystemProgram.programId), {
            fetchStatus: FetchStatus.FetchFailed,
            tx: undefined,
        });
        assert.isDefined(entry);

        expect(entry.ixFetchResult).toEqual({ status: 'failed' });
    });

    it('should report failed when the fetched transaction has no raw data', () => {
        const [entry] = entriesFor(parsedIx(SystemProgram.programId), {
            fetchStatus: FetchStatus.Fetched,
            tx: null,
        });
        assert.isDefined(entry);

        expect(entry.ixFetchResult).toEqual({ status: 'failed' });
    });

    it.each([
        ['while the raw transaction loads', FetchStatus.Fetching],
        ['when the raw fetch failed', FetchStatus.FetchFailed],
    ])('should report success for an instruction the RPC did not parse %s', (_, rawFetchStatus) => {
        const [entry] = entriesFor(partiallyDecoded(SystemProgram.programId, [FEE_PAYER, RECIPIENT]), {
            fetchStatus: rawFetchStatus,
            tx: undefined,
        });
        assert.isDefined(entry);

        expect(entry.ixFetchResult).toMatchObject({
            instruction: {
                accounts: [{ address: FEE_PAYER.toBase58() }, { address: RECIPIENT.toBase58() }],
                programAddress: SYSTEM_PROGRAM_ID,
            },
            status: 'success',
        });
    });

    it('should report failed for an instruction the RPC did not parse when its account is not in the message', () => {
        const [entry] = entriesFor(partiallyDecoded(SystemProgram.programId, [gen.publicKey(9)]), {
            fetchStatus: FetchStatus.Fetched,
            tx: RAW,
        });
        assert.isDefined(entry);

        expect(entry.ixFetchResult).toEqual({ status: 'failed' });
    });
});

function entriesFor(
    instruction: ParsedInstruction | PartiallyDecodedInstruction,
    raw: Parameters<typeof toIntentListEntries>[0]['raw'],
) {
    return toIntentListEntries({ parsed: transactionWith([instruction]), raw });
}

function transactionWith(instructions: (ParsedInstruction | PartiallyDecodedInstruction)[]): ParsedTransaction {
    assert.isDefined(PARSED_TX);
    return { ...PARSED_TX, message: { ...PARSED_TX.message, instructions } };
}

function rawWith(instructions: TransactionInstruction[]): RawTransaction {
    assert.exists(RAW);
    const messageBytes = new TransactionMessage({ instructions, payerKey: FEE_PAYER, recentBlockhash: gen.blockhash() })
        .compileToLegacyMessage()
        .serialize();
    return { ...RAW, parsedTransaction: fromMessageBytes(messageBytes) };
}

function transferIx(lamports: number): TransactionInstruction {
    return SystemProgram.transfer({ fromPubkey: FEE_PAYER, lamports, toPubkey: RECIPIENT });
}

function transferData(lamports: number): Uint8Array {
    return new Uint8Array(transferIx(lamports).data);
}

function parsedIx(programId: PublicKey): ParsedInstruction {
    return { parsed: { info: {}, type: 'transfer' }, program: 'system', programId };
}

function partiallyDecoded(programId: PublicKey, accounts: PublicKey[]): PartiallyDecodedInstruction {
    return { accounts, data: '', programId };
}
