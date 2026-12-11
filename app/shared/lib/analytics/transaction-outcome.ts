import { trackEvent } from './track-event';

export enum TransactionOutcomeEvent {
    Viewed = 'tx_outcome_viewed',
}

export const transactionOutcomeAnalytics = {
    trackViewed(outcomeClass: string, transactionVersion: string | number | undefined): void {
        trackEvent(TransactionOutcomeEvent.Viewed, {
            outcome_class: outcomeClass,
            transaction_version: transactionVersion,
        });
    },
};
