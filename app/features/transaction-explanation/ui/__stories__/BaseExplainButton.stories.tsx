import type { Meta, StoryObj } from '@storybook-config/types';
import { expect, fn, userEvent, within } from 'storybook/test';

import { BaseExplainButton } from '../BaseExplainButton';

const meta: Meta<typeof BaseExplainButton> = {
    args: { isOpen: false, onToggle: fn(), panelId: 'explanation', state: { status: 'idle' } },
    component: BaseExplainButton,
    tags: ['autodocs', 'test'],
    title: 'Features/TransactionExplanation/BaseExplainButton',
};

export default meta;
type Story = StoryObj<typeof meta>;

export const Idle: Story = {
    play: async ({ args, canvasElement }) => {
        await userEvent.click(within(canvasElement).getByRole('button', { name: 'Explain' }));
        await expect(args.onToggle).toHaveBeenCalledOnce();
    },
};

export const Waiting: Story = {
    args: { state: { status: 'waiting' } },
    play: async ({ canvasElement }) => {
        await expect(within(canvasElement).getByRole('button', { name: 'Explain' })).toBeDisabled();
    },
};

export const Open: Story = { args: { isOpen: true, state: { status: 'loading' } } };

export const Folded: Story = { args: { state: { reason: 'rejected', status: 'unavailable' } } };
