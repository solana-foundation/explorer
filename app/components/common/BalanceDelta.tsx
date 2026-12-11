import { SolBalance } from '@components/common/SolBalance';
import { toBigNumber } from '@entities/account';
import { formatUiAmount } from '@entities/token-amount';
import type { BigNumber } from 'bignumber.js';
import type BN from 'bn.js';

import { Badge } from '@/app/components/shared/ui/badge';

type DeltaValue = BigNumber | BN;

export function BalanceDelta({ delta, isSol = false }: { delta: DeltaValue; isSol?: boolean }) {
    const deltaValue = toBigNumber(delta);

    if (deltaValue.gt(0)) {
        return (
            <Badge ui="dashkit" variant="success" className="font-mono">
                <BalanceDeltaText delta={deltaValue} isSol={isSol} />
            </Badge>
        );
    } else if (deltaValue.lt(0)) {
        return (
            <Badge ui="dashkit" variant="warning" className="font-mono">
                <BalanceDeltaText delta={deltaValue} isSol={isSol} />
            </Badge>
        );
    }

    return (
        <Badge ui="dashkit" variant="default" className="bg-outer-space-800 font-mono text-outer-space-300">
            +0
        </Badge>
    );
}

export function BalanceDeltaText({ delta, isSol = false }: { delta: BigNumber; isSol?: boolean }) {
    const absValue = delta.abs();

    return (
        <>
            {delta.lt(0) ? '-' : '+'}
            {isSol ? <SolBalance lamports={BigInt(absValue.toString())} /> : formatUiAmount(absValue)}
        </>
    );
}
