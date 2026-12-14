import { InstructionNodeCard } from '@components/instruction/InstructionNodeCard';
import { CollapsibleSection } from '@components/shared/ui/collapsible-section';
import {
    inspectorSurface,
    instructionDataOf,
    InstructionNodeCards,
    InstructionSurfaceProvider,
    toInstructionNode,
} from '@entities/instruction-card';
import { useMemo } from 'react';

import { ErrorCard } from '../common/ErrorCard';
import { LoadingCard } from '../common/LoadingCard';
import type { DecodedMessageResult } from './use-decoded-message';

export function InstructionsSection({ decodedMessage }: { decodedMessage: DecodedMessageResult }) {
    const nodes = useMemo(() => {
        if (decodedMessage.status !== 'ready') return undefined;
        const { instructions, innerIxByIndex } = decodedMessage.decoded;
        return instructions.map((ix, index) =>
            toInstructionNode({
                children: innerIxByIndex
                    ?.get(index)
                    ?.map((cpi, childIndex) => cpi && toInstructionNode({ childIndex, index, ix: cpi })),
                index,
                ix,
            }),
        );
    }, [decodedMessage]);
    const surface = useMemo(
        () => inspectorSurface({ Card: InstructionNodeCard, instructionData: instructionDataOf(nodes ?? []) }),
        [nodes],
    );

    if (decodedMessage.status === 'failed' && 'failedLookupKey' in decodedMessage) {
        return <ErrorCard text={`Could not load address lookup table: ${decodedMessage.failedLookupKey}`} />;
    }

    if (decodedMessage.status === 'failed') {
        return <ErrorCard text={`Failed to decode the instructions: ${decodedMessage.decodeError}`} />;
    }

    if (!nodes) {
        return <LoadingCard />;
    }

    return (
        <CollapsibleSection id="instructions" title="Instructions" className="">
            <InstructionSurfaceProvider surface={surface}>
                <InstructionNodeCards nodes={nodes} />
            </InstructionSurfaceProvider>
        </CollapsibleSection>
    );
}
