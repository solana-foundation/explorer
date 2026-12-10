import { gen } from '@__fixtures__/gen';
import type { RawInstructions } from '@entities/instruction-card';
import {
    type ParsedInstruction,
    type ParsedTransaction,
    type PartiallyDecodedInstruction,
    type PublicKey,
    SystemProgram,
    type TransactionInstruction,
} from '@solana/web3.js';
import { assert, describe, expect, it, vi } from 'vitest';

import { FEE_PAYER, MOCK_PARSED_TX, RECIPIENT, TOKEN_ACCOUNT } from '../../ui/__fixtures__/transaction';
import { toIntentListEntries } from '../intent-list-entries';

const PARSED_TX = MOCK_PARSED_TX.data?.transactionWithMeta?.transaction;
const SYSTEM_PROGRAM_ID = SystemProgram.programId.toBase58();
const TRANSFER_IX = transferIx(1);

describe('toIntentListEntries', () => {
    it('should report loading before the raw transaction arrives', () => {
        expect(entriesFor(parsedIx(SystemProgram.programId), { fetch: vi.fn(), status: 'fetchable' })).toEqual([
            { ixFetchResult: { status: 'loading' }, programId: SYSTEM_PROGRAM_ID },
        ]);
    });

    it('should report success with the raw instruction at the same index when the raw transaction is fetched', () => {
        const [entry] = entriesFor(parsedIx(SystemProgram.programId), fetched([TRANSFER_IX]));
        assert.isDefined(entry);

        expect(entry.ixFetchResult).toMatchObject({
            instruction: { programAddress: SYSTEM_PROGRAM_ID },
            status: 'success',
        });
    });

    it('should give each row the raw instruction at its own position', () => {
        const entries = toIntentListEntries({
            parsed: transactionWith([parsedIx(SystemProgram.programId), parsedIx(SystemProgram.programId)]),
            rawInstructions: fetched([transferIx(1), transferIx(2)]),
        });

        expect(entries.map(({ ixFetchResult }) => ixFetchResult)).toEqual([
            expect.objectContaining({ instruction: expect.objectContaining({ data: transferIx(1).data }) }),
            expect.objectContaining({ instruction: expect.objectContaining({ data: transferIx(2).data }) }),
        ]);
    });

    it.each([
        [
            'the raw instruction at the same index belongs to another program',
            parsedIx(TOKEN_ACCOUNT),
            fetched([TRANSFER_IX]),
        ],
        ['the raw fetch fails', parsedIx(SystemProgram.programId), { fetch: vi.fn(), status: 'failed' as const }],
        ['the fetched transaction has no raw instructions', parsedIx(SystemProgram.programId), fetched(undefined)],
    ])('should report failed when %s', (_, instruction, rawInstructions) => {
        const [entry] = entriesFor(instruction, rawInstructions);
        assert.isDefined(entry);

        expect(entry.ixFetchResult).toEqual({ status: 'failed' });
    });

    it.each([
        ['while the raw transaction loads', { fetch: vi.fn(), status: 'fetchable' as const }],
        ['when the raw fetch failed', { fetch: vi.fn(), status: 'failed' as const }],
    ])('should report success for an instruction the RPC did not parse %s', (_, rawInstructions) => {
        const [entry] = entriesFor(partiallyDecoded(SystemProgram.programId, [FEE_PAYER, RECIPIENT]), rawInstructions);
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
        const [entry] = entriesFor(
            partiallyDecoded(SystemProgram.programId, [gen.publicKey(9)]),
            fetched([TRANSFER_IX]),
        );
        assert.isDefined(entry);

        expect(entry).toEqual({ ixFetchResult: { status: 'failed' }, programId: SYSTEM_PROGRAM_ID });
    });
});

function entriesFor(instruction: ParsedInstruction | PartiallyDecodedInstruction, rawInstructions: RawInstructions) {
    return toIntentListEntries({ parsed: transactionWith([instruction]), rawInstructions });
}

function transactionWith(instructions: (ParsedInstruction | PartiallyDecodedInstruction)[]): ParsedTransaction {
    assert.isDefined(PARSED_TX);
    return { ...PARSED_TX, message: { ...PARSED_TX.message, instructions } };
}

function fetched(instructions: TransactionInstruction[] | undefined): RawInstructions {
    return { innerInstructions: undefined, instructions, status: 'fetched' };
}

function transferIx(lamports: number): TransactionInstruction {
    return SystemProgram.transfer({ fromPubkey: FEE_PAYER, lamports, toPubkey: RECIPIENT });
}

function parsedIx(programId: PublicKey): ParsedInstruction {
    return { parsed: { info: {}, type: 'transfer' }, program: 'system', programId };
}

function partiallyDecoded(programId: PublicKey, accounts: PublicKey[]): PartiallyDecodedInstruction {
    return { accounts, data: '', programId };
}
