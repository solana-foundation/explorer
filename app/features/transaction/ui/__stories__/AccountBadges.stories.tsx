import { gen } from '@__fixtures__/gen';
import { SIGNATURE_SCHEME, type TransactionAccount } from '@explorer/parsers/transaction';
import { address } from '@solana/kit';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { expect, within } from 'storybook/test';

import { AccountBadges } from '../AccountBadges';

const baseAccount: TransactionAccount = {
    address: address(gen.blockhash(1)),
    signer: false,
    source: 'static',
    writable: false,
};

const meta: Meta<typeof AccountBadges> = {
    args: {
        account: baseAccount,
        index: 1,
        isProgram: false,
    },
    component: AccountBadges,
    tags: ['autodocs', 'test'],
    title: 'Features/Transaction/AccountBadges',
};

export default meta;
type Story = StoryObj<typeof meta>;

export const FeePayer: Story = {
    args: { index: 0 },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        expect(canvas.getByText('Fee Payer')).toBeInTheDocument();
    },
};

export const Signer: Story = {
    args: { account: { ...baseAccount, signer: true } },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        expect(canvas.getByText('Signer')).toBeInTheDocument();
    },
};

export const MlDsa44Signer: Story = {
    args: { account: { ...baseAccount, signer: true }, signatureScheme: SIGNATURE_SCHEME.mlDsa44 },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        expect(canvas.getByText('Signer')).toBeInTheDocument();
        expect(canvas.getByText('ML-DSA-44')).toBeInTheDocument();
    },
};

export const Writable: Story = {
    args: { account: { ...baseAccount, writable: true } },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        expect(canvas.getByText('Writable')).toBeInTheDocument();
    },
};

export const Program: Story = {
    args: { isProgram: true },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        expect(canvas.getByText('Program')).toBeInTheDocument();
    },
};

export const LookupTable: Story = {
    args: { account: { ...baseAccount, source: 'lookupTable' } },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        expect(canvas.getByText('Address Table Lookup')).toBeInTheDocument();
    },
};

export const AllBadges: Story = {
    args: {
        account: { ...baseAccount, signer: true, writable: true },
        index: 0,
        isProgram: true,
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        expect(canvas.getByText('Fee Payer')).toBeInTheDocument();
        expect(canvas.getByText('Signer')).toBeInTheDocument();
        expect(canvas.getByText('Writable')).toBeInTheDocument();
        expect(canvas.getByText('Program')).toBeInTheDocument();
    },
};

export const NoBadges: Story = {
    args: { index: 1 },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        expect(canvas.queryByText('Fee Payer')).not.toBeInTheDocument();
        expect(canvas.queryByText('Signer')).not.toBeInTheDocument();
    },
};
