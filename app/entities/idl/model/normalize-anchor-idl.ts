import type { IdlConst } from '@coral-xyz/anchor/dist/cjs/idl';
import { convertToCodama } from '@explorer/idl-decode/anchor';
import type { RootNode } from 'codama';

import { Logger } from '@/app/shared/lib/logger';

import { type AnchorIdl, type CodamaIdl, type LegacyAnchorEvent, type SupportedIdl } from '../lib/types';
import { getIdlSpecType } from './idl-spec';

export function normalizeAnchorIdl(idl: unknown, programAddress?: string): SupportedIdl | undefined {
    if (!idl) return undefined;
    if (getIdlSpecType(idl) !== 'legacy') return idl as SupportedIdl;

    const legacyConstants = (idl as { constants?: IdlConst[] }).constants;
    // Codama's rootNodeFromAnchor drops pre-0.30 inline-field events, and formatCodamaIdl renders the
    // Events tab only from these — so carry every legacy-shape event (one with a `fields` array), including
    // a valid event that happens to declare no fields.
    const legacyEvents = (idl as { events?: LegacyAnchorEvent[] }).events?.filter(event => Array.isArray(event.fields));
    const withAddress =
        programAddress && !(idl as { metadata?: { address?: string } }).metadata?.address
            ? { ...(idl as object), metadata: { ...(idl as { metadata?: object }).metadata, address: programAddress } }
            : idl;

    const [error, converted] = convertToCodama(withAddress as Parameters<typeof convertToCodama>[0]);
    if (error || !converted) {
        Logger.error(new Error('[idl] Failed to convert legacy IDL to Codama', { cause: error }), { programAddress });
        // Conversion failed, but the published document is still valid on-chain data. Keep it (as the raw
        // Anchor IDL) so RAW, Download, and the program name keep working instead of the IDL disappearing.
        return idl as SupportedIdl;
    }

    const root = converted as unknown as RootNode;
    const program =
        programAddress && !root.program.publicKey ? { ...root.program, publicKey: programAddress } : root.program;
    const normalized: CodamaIdl = {
        ...root,
        // Keep the IDL exactly as published on-chain so Download/RAW round-trip it; the address-injected
        // copy is only for conversion (and the root already carries the address on `program.publicKey`).
        legacyAnchorIdl: idl as AnchorIdl,
        program,
        ...(legacyConstants?.length ? { legacyConstants } : {}),
        ...(legacyEvents?.length ? { legacyEvents } : {}),
    };
    return normalized;
}
