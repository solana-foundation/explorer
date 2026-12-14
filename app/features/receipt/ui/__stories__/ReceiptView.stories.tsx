import {
    defaultReceipt,
    forBaseReceipt,
    receiptMultiTokenTransfer,
    receiptMultiTransfer3,
    receiptMultiTransfer9,
    receiptTokenTransfer,
    receiptWithDomains,
    receiptWithMemo,
} from '@features/receipt/__fixtures__/receipts';
import type { Meta, StoryObj } from '@storybook-config/types';
import { expect, fn, userEvent, within } from 'storybook/test';

import { ReceiptView } from '../ReceiptView';

const meta = {
    args: {
        downloadCsv: fn().mockResolvedValue(undefined),
        downloadPdf: fn().mockResolvedValue(undefined),
        signature: 'ExampleTransactionSignature',
        transactionPath: 'https://example.com/tx/ExampleTransactionSignature',
    },
    component: ReceiptView,
    tags: ['autodocs', 'test'],
    title: 'Features/Receipt/ReceiptView',
} satisfies Meta<typeof ReceiptView>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default = {
    args: {
        data: forBaseReceipt(defaultReceipt),
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        expect(canvas.getByText('Solana Receipt')).toBeInTheDocument();
        expect(canvas.getByRole('link', { name: 'Transaction' })).toBeInTheDocument();
        // eslint-disable-next-line no-restricted-syntax -- case-insensitive accessible name match for testing-library query
        expect(canvas.getByRole('button', { name: /share/i })).toBeInTheDocument();
    },
} satisfies Story;

export const DownloadOptions: Story = {
    args: {
        data: forBaseReceipt(defaultReceipt),
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);

        // eslint-disable-next-line no-restricted-syntax -- case-insensitive accessible name match for testing-library query
        const downloadButton = canvas.getByRole('button', { name: /download/i });
        await userEvent.click(downloadButton);

        const csvButton = await within(document.body).findByRole('button', { name: 'CSV' });
        await expect(csvButton).toBeInTheDocument();

        const pdfButton = await within(document.body).findByRole('button', { name: 'PDF' });
        await expect(pdfButton).toBeInTheDocument();
    },
};

export const WithMemo: Story = {
    args: {
        data: forBaseReceipt(receiptWithMemo),
    },
};

export const TokenTransfer: Story = {
    args: {
        data: forBaseReceipt(receiptTokenTransfer, { tokenHref: 'https://example.com/token' }),
    },
};

export const WithDomains: Story = {
    args: {
        data: forBaseReceipt(receiptWithDomains),
    },
};

export const MultiTransfer3: Story = {
    args: {
        data: forBaseReceipt(receiptMultiTransfer3),
    },
};

export const MultiTransfer9: Story = {
    args: {
        data: forBaseReceipt(receiptMultiTransfer9),
    },
};

export const MultiTokenTransfer: Story = {
    args: {
        data: forBaseReceipt(receiptMultiTokenTransfer, { tokenHref: 'https://example.com/token' }),
    },
};
