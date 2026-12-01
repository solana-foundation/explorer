export type { FormattedBaseReceipt, FormattedReceipt, FormattedReceiptToken } from '@/app/entities/token-receipt';

import type { FormattedBaseReceipt, FormattedReceipt } from '@/app/entities/token-receipt';

export type TransferRow = {
    amount: FormattedBaseReceipt['total'];
    receiver: FormattedBaseReceipt['receiver'];
    receiverHref?: string | undefined;
    sender: FormattedBaseReceipt['sender'];
    senderHref?: string | undefined;
};

export type FormattedExtendedReceipt = FormattedReceipt & {
    confirmationStatus: string | undefined;
    senderHref?: string | undefined;
    receiverHref?: string | undefined;
    tokenHref?: string | undefined;
    transfers?: TransferRow[] | undefined;
};

export type DownloadReceiptFn = () => Promise<void>;
