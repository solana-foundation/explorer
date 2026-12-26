import { parseCodamaArgs } from '@entities/instruction-card';
import { withCluster } from '@storybook-config/decorators';
import type { Meta, StoryObj } from '@storybook-config/types';

import { gen } from '@/app/__fixtures__/gen';

import { BaseAccountDataCard } from '../BaseAccountDataCard';

const meta = {
    component: BaseAccountDataCard,
    decorators: [withCluster],
    tags: ['autodocs', 'test'],
    title: 'Components/Account/BaseAccountDataCard',
} satisfies Meta<typeof BaseAccountDataCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
    args: {
        args: parseCodamaArgs({
            authority: gen.address(1),
            config: { enabled: true, threshold: 73 },
            entries: ['base64', 'A'.repeat(400)],
            epoch: 1125n,
            hash: ['base64', 'pu6QHW8aPQAYWurmAeI5AA=='],
        }),
        title: 'EpochStakesProgram: EpochStakes',
    },
};
