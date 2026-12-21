import { SIGNATURE_SCHEME } from '@explorer/parsers/transaction';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { expect, userEvent, within } from 'storybook/test';

import { SignerSignatureDetails } from '../SignerSignatureDetails';

const meta: Meta<typeof SignerSignatureDetails> = {
    args: {
        typedSignature: {
            bump: 254,
            mlDsaPublicKey: new Uint8Array(1312).fill(7),
            scheme: SIGNATURE_SCHEME.mlDsa44,
            signature: new Uint8Array(2420).fill(8),
        },
    },
    component: SignerSignatureDetails,
    tags: ['autodocs', 'test'],
    title: 'Features/Transaction/SignerSignatureDetails',
};

export default meta;
type Story = StoryObj<typeof meta>;

export const MlDsa44: Story = {
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        expect(canvas.getByText('2,420 bytes')).toBeInTheDocument();
        await userEvent.click(canvas.getByText('1,312 bytes'));
        expect(canvas.getByText('07'.repeat(1312))).toBeVisible();
    },
};
