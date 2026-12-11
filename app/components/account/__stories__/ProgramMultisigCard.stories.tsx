import { gen } from '@__fixtures__/gen';
import { makeProgramAccountData, makeProgramDataInfo } from '@entities/account/__fixtures__/account';
import { address } from '@solana/kit';
import { withClusterAndAccounts } from '@storybook-config/decorators';
import type { Meta, StoryObj } from '@storybook-config/types';
import { expect, within } from 'storybook/test';

import { ProgramMultisigCard } from '../ProgramMultisigCard';
import { withVaultLookup } from './program-multisig-decorators';

const meta = {
    component: ProgramMultisigCard,
    decorators: [withClusterAndAccounts],
    tags: ['autodocs', 'test'],
    title: 'Components/Account/ProgramMultisigCard',
} satisfies Meta<typeof ProgramMultisigCard>;

export default meta;
type Story = StoryObj<typeof meta>;

const args = {
    data: makeProgramAccountData(makeProgramDataInfo()),
};

export const Default: Story = {
    args,
    decorators: [withVaultLookup({ isSquad: true, multisig: address(gen.address(1)), version: 'v4' })],
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        expect(canvas.getByText('Squads V4')).toBeInTheDocument();
        expect(canvas.getByText('Multisig Account')).toBeInTheDocument();
        expect(canvas.getByText('Multisig Approval Threshold')).toBeInTheDocument();
    },
};

export const NotAvailable: Story = {
    args,
    decorators: [withVaultLookup(null)],
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        expect(
            canvas.getByText('Squads multisig information is not available for this upgrade authority'),
        ).toBeInTheDocument();
    },
};
