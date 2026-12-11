'use client';

import { useCluster } from '@providers/cluster';
import { useTransactionDetails, useTransactionStatus } from '@providers/transactions';
import { Cluster } from '@utils/cluster';
import { isEnvEnabled } from '@utils/env';
import { useState } from 'react';

import { transactionExplanationAnalytics } from '@/app/shared/lib/analytics';

import { type ExplanationResult, fetchExplanation } from '../api/fetch-explanation';
import { getExplanationModel } from '../model/explanation';
import { BaseTransactionExplanation } from './BaseTransactionExplanation';

/** The card that explains a transaction on a click. Mount it with the signature as its `key`. */
export function TransactionExplanation({ signature }: { signature: string }) {
    const { cluster } = useCluster();
    const info = useTransactionStatus(signature)?.data?.info;
    const transactionWithMeta = useTransactionDetails(signature)?.data?.transactionWithMeta;
    const [request, setRequest] = useState<ExplanationResult | { status: 'loading' }>();

    const model = getExplanationModel();
    const version = transactionWithMeta?.version;
    // The route refuses a request with no BotID challenge result, and the inspector reads only these versions.
    const isSupported =
        isEnvEnabled(process.env.NEXT_PUBLIC_BOTID_ENABLED) &&
        cluster === Cluster.Mainnet &&
        (version === 'legacy' || version === 0);
    if (!model || !isSupported) return undefined;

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
            state={request ?? { status: info?.confirmations === 'max' ? 'idle' : 'waiting' }}
            instructionCount={transactionWithMeta?.transaction.message.instructions.length}
            onExplain={explain}
        />
    );
}
