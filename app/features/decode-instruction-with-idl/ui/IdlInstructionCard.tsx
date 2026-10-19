import { type RawInstructionNode, UnknownDetailsCard } from '@entities/instruction-card';
import { ErrorBoundary } from 'react-error-boundary';

import type { SourcedIdlInstructionDecode } from '../model/use-idl-instruction-decode';
import { AnchorDetailsCard } from './AnchorDetailsCard';
import { CodamaInstructionCard } from './CodamaInstructionCard';
import { CustomIdlDecodeFailureCard } from './CustomIdlDecodeFailureCard';

export function IdlInstructionCard({
    node,
    decoded,
}: {
    node: RawInstructionNode;
    decoded: SourcedIdlInstructionDecode;
}) {
    if (decoded.kind === 'failed') return <CustomIdlDecodeFailureCard node={node} />;
    const unknownCard = <UnknownDetailsCard node={node} />;
    const fallback = decoded.source === 'custom' ? <CustomIdlDecodeFailureCard node={node} /> : unknownCard;
    return (
        <ErrorBoundary fallback={fallback} resetKeys={[decoded]}>
            {decoded.kind === 'codama' ? (
                <CodamaInstructionCard node={node} parsedIx={decoded.parsedIx} />
            ) : decoded.kind === 'anchor' ? (
                <AnchorDetailsCard node={node} program={decoded.program} decoded={decoded.details} />
            ) : (
                unknownCard
            )}
        </ErrorBoundary>
    );
}
