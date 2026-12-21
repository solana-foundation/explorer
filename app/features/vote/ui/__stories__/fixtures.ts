import { gen } from '@__fixtures__/gen';
import { VOTE_PROGRAM_ADDRESS } from '@explorer/parsers/programs/vote';
import type { Account } from '@providers/accounts';
import { PublicKey } from '@solana/web3.js';

import { toLegacyPublicKey } from '@/app/shared/lib/web3js-compat';

import type { Vote, VoteAccount } from '../../lib/validators';

export const BASE_SLOT = Number(gen.slot(0));

// Real testnet address so fixtures look authentic and stay pixel-stable.
const VOTE_ACCOUNT_ADDRESS = 'FMYmiwty1hMicTqzLqp4USvrjtqhsPhocquaUYMZsbPo';

export function accountFixture(): Account {
    return {
        data: {},
        executable: false,
        lamports: 339_941_212_781,
        owner: toLegacyPublicKey(VOTE_PROGRAM_ADDRESS),
        pubkey: new PublicKey(VOTE_ACCOUNT_ADDRESS),
        space: 3762,
    };
}

export function voteAccountFixture(votes: Vote[]): VoteAccount {
    return {
        info: {
            authorizedVoters: [{ authorizedVoter: storyPubkey(1), epoch: 700 }],
            authorizedWithdrawer: storyPubkey(2),
            commission: 5,
            epochCredits: [{ credits: '312779361', epoch: 700, previousCredits: '308098589' }],
            lastTimestamp: { slot: BASE_SLOT, timestamp: 1781166633 },
            nodePubkey: storyPubkey(3),
            priorVoters: [],
            rootSlot: BASE_SLOT - 1,
            votes,
        },
        type: 'vote',
    };
}

// Vote state v4 (SIMD-0185) variant: landed-vote latency plus the bps/collector fields.
export function voteAccountV4Fixture(votes: Vote[]): VoteAccount {
    const base = voteAccountFixture(votes.map(vote => ({ ...vote, latency: 1 })));
    return {
        ...base,
        info: {
            ...base.info,
            blockRevenueCollector: storyPubkey(4),
            blockRevenueCommissionBps: 10000,
            blsPubkeyCompressed: '7aW7878L1Y6fUvksMbqxP9AsEikWFtapXEdaspUkuHPdkDgDyLrkBHhG7J34zQPXhX',
            inflationRewardsCollector: new PublicKey(VOTE_ACCOUNT_ADDRESS),
            inflationRewardsCommissionBps: 500,
            pendingDelegatorRewards: '1500000000',
        },
    };
}

// gen.blockhash is a deterministic 32-byte base58 string, which is exactly a valid
// pubkey — seeded so story fixtures stay pixel-stable.
function storyPubkey(seed: number): PublicKey {
    return new PublicKey(gen.blockhash(seed));
}
