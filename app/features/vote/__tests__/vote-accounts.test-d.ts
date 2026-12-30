import { describe, expectTypeOf, it } from 'vitest';

import type { useVoteAccounts, VoteAccountsState } from '../model/vote-accounts';

describe('useVoteAccounts', () => {
    it('should give the card a closed list of states, with absence as a value', () => {
        expectTypeOf<VoteAccountsState>().toEqualTypeOf<
            | { kind: 'loading' }
            | { kind: 'failed'; retry: () => void }
            | { kind: 'unavailable' }
            | { kind: 'ready'; stake: Readonly<{ active: bigint; delinquent: bigint }> }
        >();
        expectTypeOf<ReturnType<typeof useVoteAccounts>>().toEqualTypeOf<VoteAccountsState>();
    });
});
