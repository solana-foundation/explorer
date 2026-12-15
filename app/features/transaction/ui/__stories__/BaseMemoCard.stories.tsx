import type { Meta, StoryObj } from '@storybook-config/types';

import { BaseMemoCard } from '../BaseMemoCard';

const meta: Meta<typeof BaseMemoCard> = {
    args: {
        memos: ['PAYOUT-EX-abac8c1d-741d-4d1c-af22-07dece7c0518'],
    },
    component: BaseMemoCard,
    tags: ['autodocs', 'test'],
    title: 'Features/Transaction/BaseMemoCard',
};

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const SeveralMemos: Story = {
    args: {
        memos: [
            '0xe3c344f7b37cd46c5364fa3836ebd14c6aadb068eaa5c7055a7e3775d5e0e198',
            '0x1796903591fc8ae719b4e63cdafcf2ac82cc8d4918c30e078adf45a980cfe17b',
        ],
    },
};
