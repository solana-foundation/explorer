import { gen } from '@__fixtures__/gen';
import { address } from '@solana/kit';
import { PublicKey } from '@solana/web3.js';
import { nextjsParameters, withClusterAndAccounts, withTokenInfoBatch } from '@storybook-config/decorators';
import type { Meta, StoryObj } from '@storybook-config/types';
import { expect, within } from 'storybook/test';

import type { UpgradeableLoaderAccountData } from '@/app/providers/accounts';

import { ProgramMultisigCard } from '../ProgramMultisigCard';
import { withVaultLookup } from './program-multisig-decorators';

const meta = {
    component: ProgramMultisigCard,
    decorators: [withClusterAndAccounts, withTokenInfoBatch],
    parameters: nextjsParameters,
    tags: ['autodocs', 'test'],
    title: 'Components/Account/ProgramMultisigCard',
} satisfies Meta<typeof ProgramMultisigCard>;

export default meta;
type Story = StoryObj<typeof meta>;

const args = {
    data: {
        parsed: {
            info: { programData: PublicKey.default },
            type: 'program',
        },
        program: 'bpf-upgradeable-loader',
        programData: {
            authority: PublicKey.default,
            data: ['', 'base64'],
            slot: 312_000_000,
        },
    } satisfies UpgradeableLoaderAccountData,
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
