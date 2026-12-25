import { trackEvent } from './track-event';

export enum TransactionExplanationEvent {
    Failed = 'txexp_failed',
    Requested = 'txexp_requested',
    Shown = 'txexp_shown',
}

export const transactionExplanationAnalytics = {
    trackFailed(signature: string, reason: string): void {
        trackEvent(TransactionExplanationEvent.Failed, { reason, signature });
    },

    trackRequested(signature: string): void {
        trackEvent(TransactionExplanationEvent.Requested, { signature });
    },

    trackShown(signature: string, kind: string): void {
        trackEvent(TransactionExplanationEvent.Shown, { kind, signature });
    },
};
