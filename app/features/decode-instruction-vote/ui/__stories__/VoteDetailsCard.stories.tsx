import { SYSVAR_CLOCK_ADDRESS, SYSVAR_RENT_ADDRESS, SYSVAR_SLOT_HASHES_ADDRESS } from '@__fixtures__/addresses';
import { DEFAULT_BLOCKHASH, DEFAULT_SLOT, gen } from '@__fixtures__/gen';
import { toInstructionNode } from '@entities/instruction-card';
import { instructionCardDecorators } from '@storybook-config/decorators';
import type { Meta, StoryObj } from '@storybook-config/types';
import { expect, within } from 'storybook/test';

import { VoteDetailsCard } from '../VoteDetailsCard';
import { VOTE_ACCOUNT_ADDRESS, VOTE_AUTHORITY_ADDRESS, voteParsedInstruction } from './fixtures';

const TIMESTAMP = gen.timestamp(0);

const meta = {
    component: VoteDetailsCard,
    decorators: instructionCardDecorators,
    tags: ['autodocs', 'test'],
    title: 'Features/Vote/VoteDetailsCard',
} satisfies Meta<typeof VoteDetailsCard>;

export default meta;
type Story = StoryObj<typeof meta>;

const LOCKOUTS = [
    { confirmation_count: 31, slot: DEFAULT_SLOT },
    { confirmation_count: 30, slot: DEFAULT_SLOT + 1 },
];

export const Initialize: Story = {
    args: cardArgs({
        info: {
            authorizedVoter: VOTE_AUTHORITY_ADDRESS,
            authorizedWithdrawer: VOTE_AUTHORITY_ADDRESS,
            clockSysvar: SYSVAR_CLOCK_ADDRESS,
            commission: 5,
            node: VOTE_AUTHORITY_ADDRESS,
            rentSysvar: SYSVAR_RENT_ADDRESS,
            voteAccount: VOTE_ACCOUNT_ADDRESS,
        },
        type: 'initialize',
    }),
    play: expectTitle('Vote: Initialize'),
};

export const InitializeV2: Story = {
    args: cardArgs({
        info: {
            authorizedVoter: VOTE_AUTHORITY_ADDRESS,
            authorizedVoterBlsProofOfPossession: 'mOZcyrqpCckPeKVYksZsCInRO6MZc2uc93Hf2Oeb',
            authorizedVoterBlsPubkey: 'sz/sKhfNFcN7Kcszzomb1fONZjhMClKxVx/L3EHj',
            authorizedWithdrawer: VOTE_AUTHORITY_ADDRESS,
            blockRevenueCollector: VOTE_AUTHORITY_ADDRESS,
            blockRevenueCommissionBps: 10000,
            inflationRewardsCollector: VOTE_ACCOUNT_ADDRESS,
            inflationRewardsCommissionBps: 500,
            node: VOTE_AUTHORITY_ADDRESS,
            voteAccount: VOTE_ACCOUNT_ADDRESS,
        },
        type: 'initializeV2',
    }),
    play: expectTitle('Vote: Initialize V2'),
};

export const Authorize: Story = {
    args: cardArgs({
        info: {
            authority: VOTE_AUTHORITY_ADDRESS,
            authorityType: 'Withdrawer',
            clockSysvar: SYSVAR_CLOCK_ADDRESS,
            newAuthority: VOTE_AUTHORITY_ADDRESS,
            voteAccount: VOTE_ACCOUNT_ADDRESS,
        },
        type: 'authorize',
    }),
    play: expectTitle('Vote: Authorize'),
};

export const AuthorizeCheckedWithBls: Story = {
    args: cardArgs({
        info: {
            authority: VOTE_AUTHORITY_ADDRESS,
            authorityType: {
                VoterWithBLS: {
                    bls_proof_of_possession: new Array(96).fill(7),
                    bls_pubkey: new Array(48).fill(3),
                },
            },
            clockSysvar: SYSVAR_CLOCK_ADDRESS,
            newAuthority: VOTE_AUTHORITY_ADDRESS,
            voteAccount: VOTE_ACCOUNT_ADDRESS,
        },
        type: 'authorizeChecked',
    }),
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        expect(canvas.getByText('Vote: Authorize Checked')).toBeInTheDocument();
        expect(canvas.getByText('Voter (BLS)')).toBeInTheDocument();
        expect(canvas.getByText('BLS Proof of Possession')).toBeInTheDocument();
    },
};

export const AuthorizeWithSeed: Story = {
    args: cardArgs({
        info: {
            authorityBaseKey: VOTE_AUTHORITY_ADDRESS,
            authorityOwner: VOTE_AUTHORITY_ADDRESS,
            authoritySeed: 'vote-authority-seed',
            authorityType: 'Voter',
            clockSysvar: SYSVAR_CLOCK_ADDRESS,
            newAuthority: VOTE_AUTHORITY_ADDRESS,
            voteAccount: VOTE_ACCOUNT_ADDRESS,
        },
        type: 'authorizeWithSeed',
    }),
    play: expectTitle('Vote: Authorize With Seed'),
};

export const LegacyVote: Story = {
    args: cardArgs({
        info: {
            clockSysvar: SYSVAR_CLOCK_ADDRESS,
            slotHashesSysvar: SYSVAR_SLOT_HASHES_ADDRESS,
            vote: {
                hash: DEFAULT_BLOCKHASH,
                slots: [DEFAULT_SLOT, DEFAULT_SLOT + 1, DEFAULT_SLOT + 2],
                timestamp: TIMESTAMP,
            },
            voteAccount: VOTE_ACCOUNT_ADDRESS,
            voteAuthority: VOTE_AUTHORITY_ADDRESS,
        },
        type: 'vote',
    }),
    play: expectTitle('Vote: Vote'),
};

export const VoteSwitch: Story = {
    args: cardArgs({
        info: {
            clockSysvar: SYSVAR_CLOCK_ADDRESS,
            hash: DEFAULT_BLOCKHASH,
            slotHashesSysvar: SYSVAR_SLOT_HASHES_ADDRESS,
            vote: { hash: DEFAULT_BLOCKHASH, slots: [DEFAULT_SLOT], timestamp: TIMESTAMP },
            voteAccount: VOTE_ACCOUNT_ADDRESS,
            voteAuthority: VOTE_AUTHORITY_ADDRESS,
        },
        type: 'voteSwitch',
    }),
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        expect(canvas.getByText('Vote: Vote Switch')).toBeInTheDocument();
        expect(canvas.getByText('Switch Proof Hash')).toBeInTheDocument();
    },
};

export const UpdateVoteState: Story = {
    args: cardArgs({
        info: {
            voteAccount: VOTE_ACCOUNT_ADDRESS,
            voteAuthority: VOTE_AUTHORITY_ADDRESS,
            voteStateUpdate: {
                hash: DEFAULT_BLOCKHASH,
                lockouts: LOCKOUTS,
                root: DEFAULT_SLOT - 1,
                timestamp: TIMESTAMP,
            },
        },
        type: 'updatevotestate',
    }),
    play: expectTitle('Vote: Update Vote State'),
};

export const CompactUpdateVoteStateSwitch: Story = {
    args: cardArgs({
        info: {
            hash: DEFAULT_BLOCKHASH,
            voteAccount: VOTE_ACCOUNT_ADDRESS,
            voteAuthority: VOTE_AUTHORITY_ADDRESS,
            voteStateUpdate: { hash: DEFAULT_BLOCKHASH, lockouts: LOCKOUTS, root: null, timestamp: null },
        },
        type: 'compactupdatevotestateswitch',
    }),
    play: expectTitle('Vote: Compact Update Vote State Switch'),
};

export const TowerSync: Story = {
    args: cardArgs({
        info: {
            towerSync: {
                blockId: DEFAULT_BLOCKHASH,
                hash: DEFAULT_BLOCKHASH,
                lockouts: LOCKOUTS,
                root: DEFAULT_SLOT - 1,
                timestamp: TIMESTAMP,
            },
            voteAccount: VOTE_ACCOUNT_ADDRESS,
            voteAuthority: VOTE_AUTHORITY_ADDRESS,
        },
        type: 'towersync',
    }),
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        expect(canvas.getByText('Vote: Tower Sync')).toBeInTheDocument();
        expect(canvas.getByText('Block Id')).toBeInTheDocument();
        expect(canvas.getByText('Slots (Confirmation Count)')).toBeInTheDocument();
    },
};

export const Withdraw: Story = {
    args: cardArgs({
        info: {
            destination: VOTE_AUTHORITY_ADDRESS,
            lamports: 1_000_000_000,
            voteAccount: VOTE_ACCOUNT_ADDRESS,
            withdrawAuthority: VOTE_AUTHORITY_ADDRESS,
        },
        type: 'withdraw',
    }),
    play: expectTitle('Vote: Withdraw'),
};

export const UpdateValidatorIdentity: Story = {
    args: cardArgs({
        info: {
            newValidatorIdentity: VOTE_AUTHORITY_ADDRESS,
            voteAccount: VOTE_ACCOUNT_ADDRESS,
            withdrawAuthority: VOTE_AUTHORITY_ADDRESS,
        },
        type: 'updateValidatorIdentity',
    }),
    play: expectTitle('Vote: Update Validator Identity'),
};

export const UpdateCommission: Story = {
    args: cardArgs({
        info: {
            commission: 10,
            voteAccount: VOTE_ACCOUNT_ADDRESS,
            withdrawAuthority: VOTE_AUTHORITY_ADDRESS,
        },
        type: 'updateCommission',
    }),
    play: expectTitle('Vote: Update Commission'),
};

export const UpdateCommissionBps: Story = {
    args: cardArgs({
        info: {
            commissionBps: 800,
            commissionKind: 'InflationRewards',
            voteAccount: VOTE_ACCOUNT_ADDRESS,
            withdrawAuthority: VOTE_AUTHORITY_ADDRESS,
        },
        type: 'updateCommissionBps',
    }),
    play: expectTitle('Vote: Update Commission Bps'),
};

export const UpdateCommissionCollector: Story = {
    args: cardArgs({
        info: {
            commissionKind: 'BlockRevenue',
            newCollector: VOTE_AUTHORITY_ADDRESS,
            voteAccount: VOTE_ACCOUNT_ADDRESS,
            withdrawAuthority: VOTE_AUTHORITY_ADDRESS,
        },
        type: 'updateCommissionCollector',
    }),
    play: expectTitle('Vote: Update Commission Collector'),
};

export const DepositDelegatorRewards: Story = {
    args: cardArgs({
        info: {
            deposit: 500_000_000,
            source: VOTE_AUTHORITY_ADDRESS,
            voteAccount: VOTE_ACCOUNT_ADDRESS,
        },
        type: 'depositDelegatorRewards',
    }),
    play: expectTitle('Vote: Deposit Delegator Rewards'),
};

export const UnknownInstructionFallback: Story = {
    args: cardArgs({ info: {}, type: 'someFutureInstruction' }),
    play: expectTitle('Vote Program: Unknown Instruction'),
};

function cardArgs(parsed: { info: object; type: string }) {
    const ix = voteParsedInstruction(parsed);
    return { node: toInstructionNode({ index: 0, ix }), parsed: ix.parsed };
}

function expectTitle(title: string) {
    return async ({ canvasElement }: { canvasElement: HTMLElement }) => {
        expect(within(canvasElement).getByText(title)).toBeInTheDocument();
    };
}
