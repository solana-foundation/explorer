import { gen } from '@__fixtures__/gen';
import { toInstructionNode } from '@entities/instruction-card';
import { type ParsedInstruction, SystemProgram } from '@solana/web3.js';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { InstructionIdlSelector } from '../InstructionIdlSelector';

vi.mock('@entities/idl', () => ({ ProgramIdlSelector: () => <div>IDL selector</div> }));

const TRANSFER = SystemProgram.transfer({ fromPubkey: gen.publicKey(1), lamports: 1, toPubkey: gen.publicKey(2) });
const PARSED_TRANSFER: ParsedInstruction = {
    parsed: { info: {}, type: 'transfer' },
    program: 'system',
    programId: SystemProgram.programId,
};

describe('InstructionIdlSelector', () => {
    it.each([
        ['raw', toInstructionNode({ index: 0, ix: TRANSFER })],
        ['parsed from its raw bytes', toInstructionNode({ index: 0, ix: PARSED_TRANSFER, raw: TRANSFER })],
    ])('should show the selector for an instruction %s', (_, node) => {
        render(<InstructionIdlSelector node={node} />);

        expect(screen.getByText('IDL selector')).toBeInTheDocument();
    });

    it('should hide the selector for an instruction that the RPC parsed', () => {
        const { container } = render(
            <InstructionIdlSelector node={toInstructionNode({ index: 0, ix: PARSED_TRANSFER })} />,
        );

        expect(container).toBeEmptyDOMElement();
    });
});
