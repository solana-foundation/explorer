import { SIGNATURE_SCHEME } from '@explorer/parsers/transaction';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { expect, within } from 'storybook/test';

import { SignatureSchemeBadge } from '../SignatureSchemeBadge';

const meta: Meta<typeof SignatureSchemeBadge> = {
    args: { scheme: SIGNATURE_SCHEME.ed25519 },
    component: SignatureSchemeBadge,
    tags: ['autodocs', 'test'],
    title: 'Entities/SignatureScheme/SignatureSchemeBadge',
};

export default meta;
type Story = StoryObj<typeof meta>;

export const Ed25519: Story = {
    play: async ({ canvasElement }) => {
        expect(within(canvasElement).getByText('Ed25519')).toBeInTheDocument();
    },
};

export const MlDsa44: Story = {
    args: { scheme: SIGNATURE_SCHEME.mlDsa44 },
    play: async ({ canvasElement }) => {
        expect(within(canvasElement).getByText('ML-DSA-44')).toBeInTheDocument();
    },
};
