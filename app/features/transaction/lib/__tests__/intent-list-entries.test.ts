import { FetchStatus } from '@providers/cache';
import { SystemProgram } from '@solana/web3.js';
import { assert, describe, expect, it } from 'vitest';

import { MOCK_RAW_TX, TOKEN_ACCOUNT } from '../../ui/__fixtures__/transaction';
import { toIntentListEntries } from '../intent-list-entries';

const RAW = MOCK_RAW_TX.data?.raw;
const SYSTEM_PROGRAM_ID = SystemProgram.programId.toBase58();

describe('toIntentListEntries', () => {
    it('should report loading when the raw transaction is not requested', () => {
        expect(
            toIntentListEntries({ programIds: [SYSTEM_PROGRAM_ID], raw: undefined, rawFetchStatus: undefined }),
        ).toEqual([{ ixFetchResult: { status: 'loading' }, programId: SYSTEM_PROGRAM_ID }]);
    });

    it('should report loading when the raw transaction is loading', () => {
        const [entry] = entriesFor(SYSTEM_PROGRAM_ID, { raw: undefined, rawFetchStatus: FetchStatus.Fetching });
        assert.isDefined(entry);

        expect(entry.ixFetchResult).toEqual({ status: 'loading' });
    });

    it('should report success with the raw instruction at the same index when the raw transaction is fetched', () => {
        const [entry] = entriesFor(SYSTEM_PROGRAM_ID, { raw: RAW, rawFetchStatus: FetchStatus.Fetched });
        assert.isDefined(entry);

        expect(entry.ixFetchResult).toMatchObject({
            instruction: { programAddress: SYSTEM_PROGRAM_ID },
            status: 'success',
        });
    });

    it('should report failed when the raw instruction at the same index belongs to another program', () => {
        const [entry] = entriesFor(TOKEN_ACCOUNT.toBase58(), { raw: RAW, rawFetchStatus: FetchStatus.Fetched });
        assert.isDefined(entry);

        expect(entry.ixFetchResult).toEqual({ status: 'failed' });
    });

    it('should report failed when the raw fetch fails', () => {
        const [entry] = entriesFor(SYSTEM_PROGRAM_ID, { raw: undefined, rawFetchStatus: FetchStatus.FetchFailed });
        assert.isDefined(entry);

        expect(entry.ixFetchResult).toEqual({ status: 'failed' });
    });

    it('should report failed when the fetched transaction has no raw data', () => {
        const [entry] = entriesFor(SYSTEM_PROGRAM_ID, { raw: null, rawFetchStatus: FetchStatus.Fetched });
        assert.isDefined(entry);

        expect(entry.ixFetchResult).toEqual({ status: 'failed' });
    });
});

function entriesFor(programId: string, raw: Pick<Parameters<typeof toIntentListEntries>[0], 'raw' | 'rawFetchStatus'>) {
    return toIntentListEntries({ ...raw, programIds: [programId] });
}
