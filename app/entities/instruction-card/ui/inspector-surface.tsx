import type { InstructionSurface } from '../model/surface';

export function inspectorSurface({
    Card,
    HeaderButtons,
    instructionData,
}: Pick<InstructionSurface, 'Card' | 'HeaderButtons' | 'instructionData'>): InstructionSurface {
    return {
        Card,
        HeaderButtons,
        collapsible: true,
        instructionData,
        rawInstructions: undefined,
        // eslint-disable-next-line unicorn/no-null -- SignatureResult.err is `TransactionError | null`
        result: { err: null },
        signature: undefined,
        // An inspected message has not run, so the Raw view checks the program it calls.
        validateProgram: true,
    };
}
