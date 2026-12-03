import { DEFAULT_SLOT, gen } from '@__fixtures__/gen';
import { address } from '@solana/kit';
import { PublicKey } from '@solana/web3.js';
import { nextjsParameters, withClusterAndAccounts, withTokenInfoBatch } from '@storybook-config/decorators';
import { INITIAL_VIEWPORTS, withViewportFromGlobal } from '@storybook-config/responsive-decorators';
import type { Meta, StoryObj } from '@storybook-config/types';
import { expect, within } from 'storybook/test';

import type { UpgradeableLoaderAccountData } from '@/app/providers/accounts';

import { ProgramMultisigCard } from '../ProgramMultisigCard';
import { withVaultLookup } from './program-multisig-decorators';

// Known: switching between Mobile/Tablet variants has a brief lag from viewport addon iframe resize + remount.
const meta = {
    component: ProgramMultisigCard,
    decorators: [
        withVaultLookup({ isSquad: true, multisig: address(gen.address(1)), version: 'v4' }),
        withViewportFromGlobal,
        withClusterAndAccounts,
        withTokenInfoBatch,
    ],
    parameters: {
        ...nextjsParameters,
        viewport: { options: INITIAL_VIEWPORTS },
    },
    play: async ({ canvasElement }) => {
        expect(within(canvasElement).getByText('Multisig Account')).toBeInTheDocument();
    },
    tags: ['autodocs', 'test'],
    title: 'Components/Account/ProgramMultisigCard@Media',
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
            slot: DEFAULT_SLOT,
        },
    } satisfies UpgradeableLoaderAccountData,
};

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
