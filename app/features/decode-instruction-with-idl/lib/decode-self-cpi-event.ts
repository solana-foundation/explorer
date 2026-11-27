import { codamaScalarTypeLabels, type InstructionArg, parseCodamaArgs } from '@entities/instruction-card';
import { decodeEventWithIdl } from '@explorer/idl-decode/codama';
import { instructionIsSelfCPI } from '@utils/anchor';
import { capitalizeFirstLetter } from '@utils/index';
import { getLastNodeFromPath, type RootNode } from 'codama';

import { Logger } from '@/app/shared/lib/logger';

export type SelfCpiEventDecode = { args: readonly InstructionArg[]; name: string; programName: string };

// Anchor `emit_cpi!` emits an event as a self-CPI: the instruction data is the 8-byte anchor-event tag
// followed by the event's own [discriminator + borsh payload]. Decode that payload as an event through the
// codama root (nodes-from-anchor >= 1.5 carries events) so legacy programs surface emit_cpi events without
// a built anchor Program — the codama counterpart to the self-CPI branch in decodeAnchorInstruction.
export function decodeSelfCpiEvent(data: Uint8Array, root: RootNode): SelfCpiEventDecode | undefined {
    if (!instructionIsSelfCPI(data)) return undefined;
    const decoded = decodeEventWithIdl(root, data.slice(8));
    if (decoded.kind === 'unknown') {
        // This instruction is an emit_cpi event by construction, so a decode miss is a real failure —
        // log it like the old anchor emit_cpi path instead of silently dropping the event.
        if (decoded.errors.length) {
            Logger.error(new Error('[events:self-cpi] Failed to decode emit_cpi event', { cause: decoded.errors[0] }));
        }
        return undefined;
    }
    const node = getLastNodeFromPath(decoded.decoded.path);
    return {
        args: parseCodamaArgs(decoded.decoded.data, codamaScalarTypeLabels(decoded)),
        name: node.kind === 'eventNode' ? node.name : 'event',
        programName: capitalizeFirstLetter(root.program.name),
    };
}
