import { useCluster } from '@providers/cluster';
import { useTransactionDetails, useTransactionStatus } from '@providers/transactions';
import { useId, useState } from 'react';

import { transactionExplanationAnalytics } from '@/app/shared/lib/analytics';

import { type ExplanationResult, fetchExplanation } from '../api/fetch-explanation';
import { EXPLANATION_CLUSTER } from '../config';
import { getExplanationModel } from '../env';

type RequestState = { status: 'loading' } | ExplanationResult;

export type ExplanationState = { status: 'idle' } | { status: 'waiting' } | RequestState;

/**
 * Holds the state that the Explain button and its panel share, or returns `undefined` where the feature is off. Mount
 * the calling component with the signature as its `key`.
 */
export function useTransactionExplanation(signature: string) {
    const { cluster } = useCluster();
    const info = useTransactionStatus(signature)?.data?.info;
    const transactionWithMeta = useTransactionDetails(signature)?.data?.transactionWithMeta;
    const [request, setRequest] = useState<RequestState>();
    const [isOpen, setIsOpen] = useState(false);
    const panelId = useId();

    const model = getExplanationModel();
    if (!model || cluster !== EXPLANATION_CLUSTER.id || !info) return undefined;

    const explain = async () => {
        transactionExplanationAnalytics.trackRequested(signature);
        setRequest({ status: 'loading' });
        const result = await fetchExplanation(signature, model);
        if (result.status === 'ready') {
            transactionExplanationAnalytics.trackShown(signature, result.explanation.kind);
        } else {
            transactionExplanationAnalytics.trackFailed(signature, result.reason);
        }
        setRequest(result);
    };

    const state: ExplanationState = request ?? { status: info.confirmations === 'max' ? 'idle' : 'waiting' };

    return {
        instructionCount: transactionWithMeta?.transaction.message.instructions.length,
        isOpen,
        onRetry: explain,
        onToggle: () => {
            setIsOpen(open => !open);
            // The answer stays while the panel is closed, so only the first press sends a request.
            if (!request) void explain();
        },
        panelId,
        state,
    };
}
