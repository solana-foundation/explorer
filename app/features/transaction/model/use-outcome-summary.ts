import { useProgramIdlNames } from '@entities/idl';
import { useTransactionInstructionNames } from '@entities/transaction-data/client';
import { type CacheEntry, FetchStatus } from '@providers/cache';
import { useCluster } from '@providers/cluster';
import type { TransactionStatusInfo } from '@providers/transactions';
import type { Details } from '@providers/transactions/parsed';
import { useEffect, useMemo, useRef } from 'react';

import { transactionOutcomeAnalytics } from '@/app/shared/lib/analytics';

import {
    getFailedProgramAddress,
    getOutcomeSummary,
    type OutcomeSummary,
    toOutcomeClass,
} from '../lib/outcome-summary';

export function useOutcomeSummary({
    signature,
    info,
    details,
}: {
    signature: string;
    info: TransactionStatusInfo | undefined;
    details: CacheEntry<Details> | undefined;
}): OutcomeSummary {
    const { cluster, url } = useCluster();
    const transactionWithMeta = details?.data?.transactionWithMeta ?? undefined;
    const err = info?.result.err;

    const { instructions, idlNamesSettled } = useTransactionInstructionNames(transactionWithMeta);

    const failedProgramIds = useMemo(() => {
        const failedProgramAddress = err ? getFailedProgramAddress(transactionWithMeta) : undefined;
        return failedProgramAddress === undefined ? [] : [failedProgramAddress];
    }, [err, transactionWithMeta]);
    const { idlNames, settled: errorNamesSettled } = useProgramIdlNames(failedProgramIds, cluster, url);

    const outcome = useMemo<OutcomeSummary>(
        () => (info ? getOutcomeSummary({ err, idlNames, instructions, transactionWithMeta }) : { kind: 'unknown' }),
        [info, err, idlNames, instructions, transactionWithMeta],
    );

    const detailsSettled = details?.status === FetchStatus.Fetched || details?.status === FetchStatus.FetchFailed;
    const settled = info !== undefined && detailsSettled && idlNamesSettled && errorNamesSettled;
    const outcomeClass = toOutcomeClass(outcome);
    const version = transactionWithMeta?.version;
    const trackedSignatureRef = useRef<string>(undefined);
    useEffect(() => {
        if (!settled || trackedSignatureRef.current === signature) return;
        trackedSignatureRef.current = signature;
        transactionOutcomeAnalytics.trackViewed(outcomeClass, version);
    }, [settled, signature, outcomeClass, version]);

    return outcome;
}
