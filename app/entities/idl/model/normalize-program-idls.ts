import { type ProgramIdlPair } from '../api/types';
import { normalizeAnchorIdl } from './normalize-anchor-idl';

/**
 * Normalize both IDL slots of a fetched pair once, at the fetch boundary, so the SWR cache stores the
 * converted result and every `useProgramIdls` caller reuses it instead of re-converting per render.
 * Legacy pre-0.30 Anchor IDLs become Codama root nodes; modern Anchor and Codama IDLs pass through.
 *
 * Reached only through a dynamic `import()` in the fetchers, so `convertToCodama`'s nodes-from-anchor
 * weight stays out of the First Load JS on the broadly-used `/address/*` and `/tx/*` routes.
 */
export function normalizeProgramIdlPair(pair: ProgramIdlPair, programId: string): ProgramIdlPair {
    return {
        ...pair,
        anchorIdl: normalizeAnchorIdl(pair.anchorIdl, programId),
        programMetadataIdl: normalizeAnchorIdl(pair.programMetadataIdl, programId),
    };
}
