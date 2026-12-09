import type { Meta, StoryObj } from '@storybook-config/types';
import { expect, fn, userEvent, within } from 'storybook/test';

import type { InstructionIntentResult } from '../../lib/intent';
import { BaseInstructionIntentList } from '../BaseInstructionIntentList';
import { BaseInstructionIntentListItem } from '../BaseInstructionIntentListItem';

const TRANSFER: InstructionIntentResult = {
    result: {
        interpolated: true,
        sentenceParts: [{ kind: 'text', text: 'Transfer 1 SOL to a wallet' }],
        usedAccountData: false,
    },
    status: 'ready',
};

const meta = {
    args: {
        children: Array.from({ length: 5 }, (_, index) => (
            <BaseInstructionIntentListItem key={index} index={index} intent={TRANSFER} programName="System Program" />
        )),
        ixsCount: 5,
        listId: 'intent-list',
        onToggle: fn(),
        open: false,
    },
    component: BaseInstructionIntentList,
    tags: ['autodocs', 'test'],
    title: 'Entities/InstructionIntent/BaseInstructionIntentList',
} satisfies Meta<typeof BaseInstructionIntentList>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Collapsed: Story = {
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);

        const toggle = canvas.getByTestId('instruction-intent-list-toggle');
        const count = canvas.getByTestId('instruction-intent-list-count');

        await expect(count).toHaveTextContent('5 instructions');
        await expect(toggle).toContainElement(count);
        await expect(toggle).toContainElement(canvas.getByText('What this transaction does'));
        await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    },
};

export const Open: Story = {
    args: { open: true },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);

        const toggle = canvas.getByTestId('instruction-intent-list-toggle');

        await expect(toggle).toHaveAttribute('aria-expanded', 'true');
        await expect(toggle).toHaveAttribute('aria-controls', 'intent-list');
    },
};

export const Toggle: Story = {
    play: async ({ args, canvasElement }) => {
        const canvas = within(canvasElement);

        await expect(canvas.getAllByRole('button')).toHaveLength(1);
        await userEvent.click(canvas.getByText('What this transaction does'));
        await expect(args.onToggle).toHaveBeenCalledOnce();
    },
};

export const OneInstruction: Story = {
    args: { ixsCount: 1 },
    play: async ({ canvasElement }) => {
        await expect(within(canvasElement).getByTestId('instruction-intent-list-count')).toHaveTextContent(
            '1 instruction',
        );
    },
};
