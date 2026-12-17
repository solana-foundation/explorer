import { ClusterStatsStatus } from '@providers/stats/solanaClusterStats';
import { MockStatsProvider } from '@storybook-config/__mocks__/MockStatsProvider';
import { withStats } from '@storybook-config/decorators';
import { withMockRpc } from '@storybook-config/responsive-decorators';
import type { Meta, StoryObj } from '@storybook-config/types';

import { LiveTransactionStatsCard } from '../LiveTransactionStatsCard';

const meta: Meta<typeof LiveTransactionStatsCard> = {
    component: LiveTransactionStatsCard,
    decorators: [withMockRpc, withStats],
    tags: ['autodocs', 'test'],
    title: 'Components/LiveTransactionStatsCard',
};

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

const SUB_ONE_TPS_HISTORY = [0.05, 0.12, 0.27, 0.08, 0.15, 0.2, 0.03, 0.1];

export const BelowOneTps: Story = {
    decorators: [
        Story => (
            <MockStatsProvider
                performance={{
                    avgTps: 0.27,
                    historyMaxTps: 0.27,
                    perfHistory: { long: [0.13], medium: [0.13, 0.12], short: SUB_ONE_TPS_HISTORY },
                    status: ClusterStatsStatus.Ready,
                    transactionCount: 103n,
                }}
            >
                <Story />
            </MockStatsProvider>
        ),
    ],
};
