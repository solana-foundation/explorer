import { DEFAULT_RPC_URL } from '@__fixtures__/gen';
import { rootNodeFromAnchor } from '@codama/nodes-from-anchor';
import type { AnchorIdl, CodamaIdl, ProgramIdls } from '@entities/idl';
import { IdlVariant } from '@entities/idl/@x/program-metadata';
import anchorLegacyIdl from '@entities/idl/mocks/anchor/anchor-legacy-account_compression-compr6CUsB5m2jS4Y3831ztGSTnDpnKJTKS95d64XVq.json';
import codamaIdl from '@entities/idl/mocks/codama/codama-1.0.0-ProgM6JCCvbYkfKqJYHePx4xxSUSqJp7rh8Lyv7nk7S.json';
import { normalizeAnchorIdl } from '@entities/idl/model/normalize-anchor-idl';
import { PublicKey } from '@solana/web3.js';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { Cluster } from '@/app/utils/cluster';

import ProgramName from '../program-name';

const mocks = vi.hoisted(() => ({ useProgramIdls: vi.fn() }));

vi.mock('@entities/idl/@x/program-metadata', async importOriginal => ({
    ...(await importOriginal<typeof import('@entities/idl/@x/program-metadata')>()),
    useProgramIdls: mocks.useProgramIdls,
}));
vi.mock('@/app/utils/anchor', () => ({ AnchorProgramName: () => <span>Anchor program name</span> }));

const PROGRAM_ID = new PublicKey(codamaIdl.program.publicKey);
const CODAMA = codamaIdl as unknown as CodamaIdl;
const MODERN_ANCHOR = anchorLegacyIdl as unknown as AnchorIdl;
// A legacy Anchor IDL as it reaches the UI after the fetcher normalizes it: a Codama root that still
// carries the published Anchor IDL on `legacyAnchorIdl`. Its name is `account_compression`.
const LEGACY_AS_CODAMA = normalizeAnchorIdl(anchorLegacyIdl, PROGRAM_ID.toString()) as CodamaIdl;

describe('ProgramName', () => {
    beforeEach(() => mocks.useProgramIdls.mockReset());

    it('should read the IDLs with suspense', () => {
        mockIdls([]);

        renderName();

        expect(mocks.useProgramIdls).toHaveBeenCalledWith(PROGRAM_ID.toString(), DEFAULT_RPC_URL, Cluster.Mainnet, {
            suspense: true,
        });
    });

    it.each([
        ['the program has no IDL', []],
        [
            'the only IDL is a modern Anchor IDL from the Anchor IDL account',
            [{ idl: MODERN_ANCHOR, idlAddress: undefined, source: IdlVariant.Anchor, standard: 'Anchor' }],
        ],
    ] satisfies [string, NonNullable<ProgramIdls['idls']>][])(
        'should defer to the Anchor program name when %s',
        (_, idls) => {
            mockIdls(idls);

            renderName();

            expect(screen.getByText('Anchor program name')).toBeInTheDocument();
        },
    );

    // r4473558547 / r4629080363: a program with only a legacy Anchor IDL (now a Codama root from the
    // Anchor PDA) kept resolving to "Unknown Program" because the name was deferred to a built Anchor
    // Program the legacy IDL can't produce. Name it from the converted root instead.
    it('should name a legacy Anchor IDL from the Anchor PDA by its converted Codama root', () => {
        mockIdls([{ idl: LEGACY_AS_CODAMA, idlAddress: undefined, source: IdlVariant.Anchor, standard: 'Codama' }]);

        renderName();

        expect(screen.getByText('Account Compression')).toBeInTheDocument();
        expect(screen.queryByText('Anchor program name')).not.toBeInTheDocument();
    });

    it('should name the program from the PMP Codama IDL', () => {
        mockIdls([{ idl: CODAMA, idlAddress: undefined, source: IdlVariant.ProgramMetadata, standard: 'Codama' }]);

        renderName();

        expect(screen.getByText('ProgramMetadata')).toBeInTheDocument();
    });

    it('should name the program from the PMP IDL over the Anchor IDL account', () => {
        mockIdls([
            { idl: CODAMA, idlAddress: undefined, source: IdlVariant.ProgramMetadata, standard: 'Codama' },
            { idl: LEGACY_AS_CODAMA, idlAddress: undefined, source: IdlVariant.Anchor, standard: 'Codama' },
        ]);

        renderName();

        expect(screen.getByText('ProgramMetadata')).toBeInTheDocument();
    });

    it('should name a legacy IDL served over the PMP by its converted Codama root', () => {
        mockIdls([
            { idl: LEGACY_AS_CODAMA, idlAddress: undefined, source: IdlVariant.ProgramMetadata, standard: 'Codama' },
        ]);

        renderName();

        expect(screen.getByText('Account Compression')).toBeInTheDocument();
    });
});

function mockIdls(idls: ProgramIdls['idls']) {
    mocks.useProgramIdls.mockReturnValue({ idls });
}

function renderName() {
    return render(
        <ProgramName
            programId={PROGRAM_ID}
            url={DEFAULT_RPC_URL}
            cluster={Cluster.Mainnet}
            defaultName="Default name"
        />,
    );
}
