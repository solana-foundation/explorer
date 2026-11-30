import { type CodamaIdl, type SupportedIdl } from './types';

/**
 * The IDL as it was published on-chain — what "Download IDL" and the RAW view should expose.
 *
 * A legacy pre-0.30 Anchor IDL is converted to a Codama root for display, but that generated root was
 * never published (and is much larger). Return the original Anchor JSON carried on `legacyAnchorIdl`
 * instead; modern Anchor and native Codama IDLs are already the published form, so pass them through.
 */
export function publishedIdl(idl: SupportedIdl): SupportedIdl {
    return (idl as CodamaIdl).legacyAnchorIdl ?? idl;
}
