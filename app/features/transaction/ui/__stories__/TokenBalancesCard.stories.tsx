import { PublicKey } from '@solana/web3.js';
import { withClusterAndAccounts } from '@storybook-config/decorators';
import type { Meta, StoryObj } from '@storybook-config/types';

import { DEFAULT_SIGNATURE, MOCK_PARSED_TX, MOCK_STATUS, RECIPIENT, TOKEN_MINT } from '../__fixtures__/transaction';
import { withTransaction } from '../__fixtures__/withTransactionProviders';
import { TokenBalancesCard, TokenBalancesCardInner } from '../TokenBalancesCard';

const metaConnected: Meta<typeof TokenBalancesCard> = {
    args: {
        signature: DEFAULT_SIGNATURE,
    },
    component: TokenBalancesCard,
    tags: ['autodocs', 'test'],
    title: 'Features/Transaction/TokenBalancesCard',
};

export default metaConnected;
type Story = StoryObj<typeof metaConnected>;

export const WithTokenBalances: Story = {
    decorators: [withTransaction({ [DEFAULT_SIGNATURE]: MOCK_PARSED_TX }, { [DEFAULT_SIGNATURE]: MOCK_STATUS })],
};

export const NoBalanceChanges: Story = {
    decorators: [withTransaction({}, {})],
};

const SAMPLE_ROWS = [
    {
        account: RECIPIENT,
        accountIndex: 0,
        decimals: 6,
        mint: TOKEN_MINT.toBase58(),
        owner: RECIPIENT.toBase58(),
        postAmount: 1500000n,
        preAmount: 500000n,
    },
    {
        account: new PublicKey('GsbwXfJraMomNxBcpR3DBr9yoWR2PmN93PEaYJz7MSTN'),
        accountIndex: 1,
        decimals: 9,
        mint: new PublicKey('So11111111111111111111111111111111111111112').toBase58(),
        owner: new PublicKey('9noXzpXnkyEcKF3AeXqUHTdR59V5uvrRBUZ9bwfQwxNq').toBase58(),
        postAmount: 50250000000n,
        preAmount: 52750000000n,
    },
];

export const Inner_MultipleRows = {
    args: {
        rows: SAMPLE_ROWS,
    },
    decorators: [withClusterAndAccounts],
    render: args => <TokenBalancesCardInner {...args} />,
} satisfies StoryObj<typeof TokenBalancesCardInner>;

export const Inner_PositiveDelta: StoryObj<typeof TokenBalancesCardInner> = {
    args: {
        rows: SAMPLE_ROWS.slice(0, 1),
    },
    decorators: [withClusterAndAccounts],
    render: args => <TokenBalancesCardInner {...args} />,
};

export const Inner_NegativeDelta: StoryObj<typeof TokenBalancesCardInner> = {
    args: {
        rows: SAMPLE_ROWS.slice(1, 2),
    },
    decorators: [withClusterAndAccounts],
    render: args => <TokenBalancesCardInner {...args} />,
};
