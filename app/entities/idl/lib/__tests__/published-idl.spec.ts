import { describe, expect, it } from 'vitest';

import anchorLegacyIdl from '../../mocks/anchor/anchor-legacy-account_compression-compr6CUsB5m2jS4Y3831ztGSTnDpnKJTKS95d64XVq.json';
import codamaIdl from '../../mocks/codama/codama-1.0.0-ProgM6JCCvbYkfKqJYHePx4xxSUSqJp7rh8Lyv7nk7S.json';
import { normalizeAnchorIdl } from '../../model/normalize-anchor-idl';
import { publishedIdl } from '../published-idl';
import { type CodamaIdl, type SupportedIdl } from '../types';

const ADDRESS = 'compr6CUsB5m2jS4Y3831ztGSTnDpnKJTKS95d64XVq';

describe('publishedIdl', () => {
    it('should return the original Anchor JSON for a converted legacy IDL, not the generated Codama root', () => {
        const root = normalizeAnchorIdl(anchorLegacyIdl, ADDRESS) as CodamaIdl;
        // sanity: the converted root is what the UI renders, and it is a Codama root node
        expect(root.kind).toBe('rootNode');

        const result = publishedIdl(root);

        // the published form is the pre-0.30 Anchor JSON carried on legacyAnchorIdl, not a Codama root
        expect(result).toBe(root.legacyAnchorIdl);
        expect((result as { kind?: string }).kind).toBeUndefined();
        expect((result as { name?: string }).name).toBe('account_compression');
    });

    // A legacy IDL without metadata.address gets an address injected only for conversion; the published
    // form must stay byte-identical to what's on-chain (no injected field).
    it('should not add the context address to the published IDL of an address-less legacy IDL', () => {
        const withoutAddress = { ...anchorLegacyIdl, metadata: undefined };
        const root = normalizeAnchorIdl(withoutAddress, ADDRESS) as CodamaIdl;

        const result = publishedIdl(root) as { metadata?: { address?: string } };

        expect(result).toBe(withoutAddress);
        expect(result.metadata?.address).toBeUndefined();
    });

    it('should pass a native Codama IDL through unchanged', () => {
        const idl = codamaIdl as unknown as SupportedIdl;
        expect(publishedIdl(idl)).toBe(idl);
    });
});
