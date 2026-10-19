import { ProgramIdlSelector } from '@entities/idl';
import type { InstructionNode } from '@entities/instruction-card';

// A custom IDL decodes only raw instruction bytes, so a parsed instruction gets no selector.
export function InstructionIdlSelector({ node }: { node: InstructionNode }) {
    // eslint-disable-next-line unicorn/no-null -- a React component returns null to render nothing
    return 'parsed' in node.ix ? null : <ProgramIdlSelector programAddress={node.programId.toBase58()} />;
}
