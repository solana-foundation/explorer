import { trackEvent } from './track-event';

export enum EReceiptDownloadFormat {
    Csv = 'csv',
    Pdf = 'pdf',
}

export enum ReceiptEvent {
    ButtonClicked = 'rcpt_button_clicked',
    Download = 'rcpt_download',
    NoReceipt = 'rcpt_no_receipt',
    NoReceiptAutoRedirect = 'rcpt_no_receipt_auto_redirect',
    ShareCopyLink = 'rcpt_share_copy_link',
    ShareNative = 'rcpt_share_native',
    ShareOnX = 'rcpt_share_on_x',
    ViewTxClicked = 'rcpt_view_tx_clicked',
    Viewed = 'rcpt_viewed',
}

export const receiptAnalytics = {
    trackButtonClicked(signature: string): void {
        trackEvent(ReceiptEvent.ButtonClicked, { signature });
    },

    trackDownload(signature: string, format: EReceiptDownloadFormat): void {
        trackEvent(ReceiptEvent.Download, { format, signature });
    },

    trackNoReceipt(signature: string): void {
        trackEvent(ReceiptEvent.NoReceipt, { signature });
    },

    trackNoReceiptAutoRedirect(signature: string): void {
        trackEvent(ReceiptEvent.NoReceiptAutoRedirect, { signature });
    },

    trackShareCopyLink(signature: string): void {
        trackEvent(ReceiptEvent.ShareCopyLink, { signature });
    },

    trackShareNative(signature: string): void {
        trackEvent(ReceiptEvent.ShareNative, { signature });
    },

    trackShareOnX(signature: string): void {
        trackEvent(ReceiptEvent.ShareOnX, { signature });
    },

    trackViewTxClicked(signature: string): void {
        trackEvent(ReceiptEvent.ViewTxClicked, { signature });
    },

    trackViewed(signature: string, receiptType: 'sol' | 'token'): void {
        trackEvent(ReceiptEvent.Viewed, { receipt_type: receiptType, signature });
    },
};
