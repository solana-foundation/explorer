import { gen } from '@__fixtures__/gen';
import { address } from '@solana/kit';
import { withViewportFromGlobal } from '@storybook-config/responsive-decorators';
import type { Meta, StoryObj } from '@storybook-config/types';
import { expect, within } from 'storybook/test';

import { ProgramMultisigCard } from '../ProgramMultisigCard';
import { withVaultLookup } from './program-multisig-decorators';
import * as Base from './ProgramMultisigCard.stories';

// Known: switching between Mobile/Tablet variants has a brief lag from viewport addon iframe resize + remount.
const meta = {
    component: ProgramMultisigCard,
    decorators: [
        withVaultLookup({ isSquad: true, multisig: address(gen.address(1)), version: 'v4' }),
        withViewportFromGlobal,
        ...Base.default.decorators,
    ],
    play: async ({ canvasElement }) => {
        expect(within(canvasElement).getByText('Multisig Account')).toBeInTheDocument();
    },
    tags: ['autodocs', 'test'],
    title: 'Components/Account/ProgramMultisigCard@Media',
} satisfies Meta<typeof ProgramMultisigCard>;

export default meta;
type Story = StoryObj<typeof meta>;

const args = Base.Default.args;

export const Mobile: Story = {
    args,
    globals: { viewport: { value: 'iphonex' } },
};

export const TabletPortrait: Story = {
    args,
    globals: { viewport: { value: 'ipad' } },
};

export const TabletLandscape: Story = {
    args,
    globals: { viewport: { isRotated: true, value: 'ipad' } },
};
