import { ProgramIdlSelector } from '@entities/idl';
import type { InstructionNode } from '@entities/instruction-card';

// A custom IDL decodes only raw instruction bytes, so an instruction that the RPC parsed gets no selector.
export function InstructionIdlSelector({ node }: { node: InstructionNode }) {
    const hasRawBytes = !('parsed' in node.ix) || node.raw !== undefined;
    // eslint-disable-next-line unicorn/no-null -- a React component returns null to render nothing
    return hasRawBytes ? <ProgramIdlSelector programAddress={node.programId.toBase58()} /> : null;
}
