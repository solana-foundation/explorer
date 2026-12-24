'use client';

import { useCluster } from '@providers/cluster';
import { useTransactionDetails, useTransactionStatus } from '@providers/transactions';
import { useState } from 'react';

import { transactionExplanationAnalytics } from '@/app/shared/lib/analytics';

import { type ExplanationResult, fetchExplanation } from '../api/fetch-explanation';
import { getExplanationModel } from '../env';
import { EXPLANATION_CLUSTER } from '../model/explanation';
import { BaseTransactionExplanation } from './BaseTransactionExplanation';

/** The card that explains a transaction on a click. Mount it with the signature as its `key`. */
export function TransactionExplanation({ signature }: { signature: string }) {
    const { cluster } = useCluster();
    const info = useTransactionStatus(signature)?.data?.info;
    const transactionWithMeta = useTransactionDetails(signature)?.data?.transactionWithMeta;
    const [request, setRequest] = useState<ExplanationResult | { status: 'loading' }>();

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

    return (
        <BaseTransactionExplanation
            state={request ?? { status: info.confirmations === 'max' ? 'idle' : 'waiting' }}
            instructionCount={transactionWithMeta?.transaction.message.instructions.length}
            onExplain={explain}
        />
    );
}
