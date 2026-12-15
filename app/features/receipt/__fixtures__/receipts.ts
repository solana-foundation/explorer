import { gen } from '@__fixtures__/gen';
import { toMemoDisplayText } from '@entities/transaction-data';

import { Cluster } from '@/app/utils/cluster';

import { formatReceiptData } from '../model/receipt-data';
import type { Receipt, ReceiptToken } from '../model/types';
import { messageForReason } from '../receipt-page';
import type { FormattedExtendedReceipt, FormattedReceipt } from '../types';

const CLUSTER = Cluster.Mainnet;

const SENDER = gen.address(1);
const RECEIVER = gen.address(2);
const extraReceiver = (index: number): string => gen.address(index + 3);

const raw = {
    date: 1737100062,
    receiver: RECEIVER,
    sender: SENDER,
};

const baseSolReceipt: Receipt = {
    date: raw.date,
    fee: 5000,
    receiver: raw.receiver,
    sender: raw.sender,
    total: 143250000000,
    type: 'sol',
};

export const longMemoText = toMemoDisplayText(
    'This is a longer description that demonstrates how the receipt component handles extended text content, including a couple of sentences about the purpose of the payment and any additional context relevant to the transaction.',
);

export const defaultReceipt: FormattedReceipt = formatReceiptData(baseSolReceipt, CLUSTER);

export const receiptWithMemo: FormattedReceipt = formatReceiptData(
    { ...baseSolReceipt, memo: longMemoText, total: 50000000000 },
    CLUSTER,
);

export const receiptLargeAmount: FormattedReceipt = (() => {
    const formatted = formatReceiptData({ ...baseSolReceipt, total: 100000000000000 }, CLUSTER);
    return {
        ...formatted,
        receiver: { ...formatted.receiver, truncated: raw.receiver },
    };
})();

export const receiptLargeAmountWithMemo: FormattedReceipt = formatReceiptData(
    { ...baseSolReceipt, memo: toMemoDisplayText('Large transfer'), total: 100000000000 },
    CLUSTER,
);

export const receiptWithDomains: FormattedReceipt = (() => {
    const formatted = formatReceiptData({ ...baseSolReceipt, total: 2500000000 }, CLUSTER);
    return {
        ...formatted,
        receiver: { ...formatted.receiver, domain: 'bob.sns' },
        sender: { ...formatted.sender, domain: 'alex.sns' },
    };
})();

const USDC_MINT = '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU';
const USDC_LOGO =
    'https://raw.githubusercontent.com/solana-labs/token-list/main/assets/mainnet/4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU/logo.png';

export const receiptTokenTransfer: FormattedReceipt = formatReceiptData(
    {
        date: raw.date,
        fee: 5000,
        logoURI: USDC_LOGO,
        mint: USDC_MINT,
        receiver: raw.receiver,
        sender: raw.sender,
        symbol: 'USDC',
        total: { amount: 1_250_750_000n, decimals: 6 },
        type: 'token',
    },
    CLUSTER,
);

export const receiptTokenTransferSimple: FormattedReceipt = formatReceiptData(
    {
        date: raw.date,
        fee: 5000,
        logoURI: undefined,
        memo: longMemoText,
        mint: undefined,
        receiver: raw.receiver,
        sender: raw.sender,
        symbol: 'USDC',
        total: { amount: 1_250_750_000n, decimals: 6 },
        type: 'token',
    },
    CLUSTER,
);

export const receiptMultiTransfer3: FormattedReceipt = formatReceiptData(
    {
        ...baseSolReceipt,
        total: 350000000,
        transfers: [
            { receiver: extraReceiver(0), sender: raw.sender, total: 100000000 },
            { receiver: extraReceiver(1), sender: raw.sender, total: 50000000 },
            { receiver: extraReceiver(2), sender: raw.sender, total: 200000000 },
        ],
    },
    CLUSTER,
);

export const receiptMultiTransfer9: FormattedReceipt = formatReceiptData(
    {
        ...baseSolReceipt,
        total: 1125000000,
        transfers: Array.from({ length: 9 }, (_, i) => ({
            receiver: extraReceiver(i),
            sender: raw.sender,
            total: (i + 1) * 25000000,
        })),
    },
    CLUSTER,
);

const multiTokenTransfer: ReceiptToken = {
    date: raw.date,
    fee: 10001,
    logoURI: USDC_LOGO,
    mint: USDC_MINT,
    receiver: raw.receiver,
    sender: raw.sender,
    symbol: 'USDC',
    total: { amount: 1_000_841n, decimals: 6 },
    transfers: [
        { receiver: extraReceiver(0), sender: raw.sender, total: { amount: 1_000_000n, decimals: 6 } },
        { receiver: extraReceiver(1), sender: raw.sender, total: { amount: 841n, decimals: 6 } },
    ],
    type: 'token',
};

export const receiptMultiTokenTransfer: FormattedReceipt = formatReceiptData(multiTokenTransfer, CLUSTER);

export const receiptMultiTokenTransferWithMemo: FormattedReceipt = formatReceiptData(
    { ...multiTokenTransfer, memo: toMemoDisplayText('Payroll batch — Q2') },
    CLUSTER,
);

export const receiptMultiTokenTransferWithLongMemo: FormattedReceipt = formatReceiptData(
    { ...multiTokenTransfer, memo: longMemoText },
    CLUSTER,
);

export const mixedMintNoReceiptMessage = messageForReason('mixed-mint');

export const innerInstructionsNoReceiptMessage = messageForReason('inner-transfers');

export function forBaseReceipt(
    data: FormattedReceipt,
    overrides?: Partial<FormattedExtendedReceipt>,
): FormattedExtendedReceipt {
    return {
        ...data,
        confirmationStatus: 'finalized',
        receiverHref: 'https://example.com/receiver',
        senderHref: 'https://example.com/sender',
        ...overrides,
    };
}
