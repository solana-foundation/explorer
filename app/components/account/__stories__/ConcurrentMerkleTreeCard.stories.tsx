import { nextjsParameters, withCluster } from '@storybook-config/decorators';
import type { Meta, StoryObj } from '@storybook-config/types';

import { ConcurrentMerkleTreeCard } from '../ConcurrentMerkleTreeCard';
import { CONCURRENT_MERKLE_TREE_ACCOUNT } from './mocks/concurrent-merkle-tree';

const meta = {
    component: ConcurrentMerkleTreeCard,
    decorators: [withCluster],
    parameters: nextjsParameters,
    tags: ['autodocs', 'test'],
    title: 'Components/Account/ConcurrentMerkleTreeCard',
} satisfies Meta<typeof ConcurrentMerkleTreeCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
    args: { tree: CONCURRENT_MERKLE_TREE_ACCOUNT },
};

export const DeepTree: Story = {
    args: {
        tree: {
            ...CONCURRENT_MERKLE_TREE_ACCOUNT,
            maxBufferSize: 16,
            maxDepth: 14,
            rightMostIndex: 11_287,
            sequenceNumber: 124_998n,
        },
    },
};
