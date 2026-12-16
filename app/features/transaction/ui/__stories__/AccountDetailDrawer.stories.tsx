import { gen } from '@__fixtures__/gen';
import type { TransactionAccount } from '@explorer/parsers/transaction';
import { address } from '@solana/kit';
import { SYSTEM_PROGRAM_ADDRESS } from '@solana-program/system';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { withClusterAndAccounts } from '@storybook-config/decorators';
import { expect, fn, within } from 'storybook/test';

import { AccountDetailDrawer } from '../AccountDetailDrawer';

const mockAccount: TransactionAccount = {
    address: address(gen.blockhash(2)),
    signer: true,
    source: 'static',
    writable: true,
};

const meta: Meta<typeof AccountDetailDrawer> = {
    args: {
        account: mockAccount,
        index: 0,
        isProgram: false,
        onOpenChange: fn(),
        open: true,
    },
    component: AccountDetailDrawer,
    decorators: [withClusterAndAccounts],
    parameters: {
        // Render at mobile viewport to match intended use case
        viewport: { defaultViewport: 'mobile1' },
    },
    tags: ['autodocs', 'test'],
    title: 'Features/Transaction/AccountDetailDrawer@Media',
};

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
    args: {
        account: {
            address: SYSTEM_PROGRAM_ADDRESS,
            signer: false,
            source: 'static',
            writable: false,
        },
        index: 3,
        isProgram: true,
    },
    play: async () => {
        const body = within(document.body);
        await body.findByRole('dialog');
        expect(body.getByText('Account 4')).toBeInTheDocument();
    },
};
