import { InstructionFields, type InstructionNode, note, UnknownDetailsCard } from '@entities/instruction-card';

export function CustomIdlDecodeFailureCard({ node }: { node: InstructionNode }) {
    return (
        <UnknownDetailsCard node={node}>
            <InstructionFields
                fields={[note('The custom IDL could not decode this instruction.')]}
                programId={node.programId}
            />
        </UnknownDetailsCard>
    );
}
