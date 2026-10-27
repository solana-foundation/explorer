import type { Meta, StoryObj } from '@storybook-config/types';
import { expect, userEvent, within } from 'storybook/test';

import { McpDocsOverviewView } from '../McpDocsOverviewView';

const meta = {
    component: McpDocsOverviewView,
    parameters: { layout: 'fullscreen' },
    tags: ['autodocs', 'test'],
    title: 'Features/McpDocs/Overview',
} satisfies Meta<typeof McpDocsOverviewView>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const SwitchesSections: Story = {
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);

        await userEvent.click(canvas.getByRole('tab', { name: 'Cursor' }));
        await expect(await canvas.findByText('mcpServers', { exact: false })).toBeVisible();

        const [responseTab] = canvas.getAllByRole('tab', { name: 'Response' });
        if (!responseTab) throw new Error('Expected a Response tab');
        await userEvent.click(responseTab);
        await expect(await canvas.findByText('EPjFWdd5', { exact: false })).toBeVisible();
    },
};
