import type { AccountHistory } from './types';

export function getUnfetchedSignatures(history: AccountHistory): string[] {
    return history.fetched
        .map(({ signature }) => signature)
        .filter(
            signature =>
                !history.tokenTransfersMap?.has(signature) && !history.failedTransactionSignatures?.has(signature),
        );
}

export function getFailedSignatures(history: AccountHistory): string[] {
    return history.fetched
        .map(({ signature }) => signature)
        .filter(signature => history.failedTransactionSignatures?.has(signature));
}
