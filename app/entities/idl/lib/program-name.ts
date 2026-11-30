import { snakeToTitleCase } from '@utils/index';

import { type CodamaIdl } from './types';

type SourcedIdlLike = { standard: 'Anchor' | 'Codama'; idl: unknown };

/**
 * The display program name resolved from a program's IDLs (PMP-first), or `undefined` so the caller can
 * fall back to a built Anchor `Program` / native label.
 *
 * Understands converted-legacy Codama roots: a legacy Anchor IDL is normalized to a Codama root before
 * it reaches the UI, so a built Anchor `Program` can no longer name it. We read the published Anchor
 * name off the root's `legacyAnchorIdl` through `snakeToTitleCase`, matching master's
 * `getAnchorProgramName` byte-for-byte (e.g. Squads v4 → "Squads Multisig"). Native Codama roots fall
 * back to their capitalized `program.name`.
 */
export function programNameFromIdls(idls: readonly SourcedIdlLike[] | undefined): string | undefined {
    const selected = idls?.at(0);
    if (!selected || selected.standard !== 'Codama') return undefined;
    return programNameFromCodamaRoot(selected.idl as CodamaIdl);
}

export function programNameFromCodamaRoot(root: CodamaIdl): string | undefined {
    const legacy = root.legacyAnchorIdl as { metadata?: { name?: string }; name?: string } | undefined;
    const legacyName = legacy?.metadata?.name ?? legacy?.name;
    if (legacyName) return snakeToTitleCase(legacyName);
    const name = root.program?.name;
    return name ? capitalizeWords(name) : undefined;
}

function capitalizeWords(name: string): string {
    return name
        .split(' ')
        .map(word => word.charAt(0).toUpperCase() + word.slice(1))
        .join(' ');
}
