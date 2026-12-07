import { gen } from '@__fixtures__/gen';
import { type AnchorIdl, IdlVariant, type ProgramIdls } from '@entities/idl';
import anchorModernIdl from '@entities/idl/mocks/anchor/anchor-0.30.1-devi51mZmdwUJGU9hjN27vEz64Gps7uUefqxg27EAtH.json';
import { useSquadsMultisig, useSquadsMultisigLookup } from '@entities/squads-multisig';
import { SQUADS_V3_ADDRESS, SQUADS_V4_ADDRESS } from '@explorer/decoder-squads/program-ids';
import type { SquadsVault } from '@explorer/decoder-squads/vault-check';
import { address } from '@solana/kit';
import { PublicKey } from '@solana/web3.js';
import { render, screen } from '@testing-library/react';
import { Cluster } from '@utils/cluster';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { UpgradeableLoaderAccountData } from '@/app/providers/accounts';

import { ProgramMultisigCard } from '../ProgramMultisigCard';

const idlState: ProgramIdls = { idls: [] };

vi.mock('@providers/cluster', async importOriginal => ({
    ...(await importOriginal<typeof import('@providers/cluster')>()),
    useCluster: () => ({ cluster: Cluster.Mainnet, url: 'http://localhost' }),
}));
vi.mock('@/app/entities/idl/model/use-program-idls', () => ({ useProgramIdls: () => idlState }));
vi.mock('@entities/squads-multisig', async importOriginal => ({
    ...(await importOriginal<typeof import('@entities/squads-multisig')>()),
    useSquadsMultisig: vi.fn(() => ({ data: undefined })),
    useSquadsMultisigLookup: vi.fn(),
}));

const UPGRADE_AUTHORITY = gen.publicKey(1);
const MULTISIG = address(gen.address(2));

const PROGRAM_DATA: UpgradeableLoaderAccountData = {
    parsed: { info: { programData: PublicKey.default }, type: 'program' },
    program: 'bpf-upgradeable-loader',
    programData: { authority: UPGRADE_AUTHORITY, data: ['', 'base64'], slot: 0 },
};

describe('ProgramMultisigCard', () => {
    beforeEach(() => {
        vi.mocked(useSquadsMultisig)
            .mockClear()
            .mockReturnValue({ data: undefined } as ReturnType<typeof useSquadsMultisig>);
        mockVaultLookup({ isSquad: true, multisig: MULTISIG, version: 'v4' });
        idlState.idls = [anchorIdlAccount('anchor_program')];
    });

    it('should show the upgrade authority as the multisig vault', () => {
        render(<ProgramMultisigCard data={PROGRAM_DATA} />);

        expect(screen.getByText('Multisig Vault')).toBeInTheDocument();
        expect(screen.getByText(UPGRADE_AUTHORITY.toBase58())).toBeInTheDocument();
        expect(screen.getByText(MULTISIG)).toBeInTheDocument();
    });

    it.each([
        ['v3', 'Squads V3', SQUADS_V3_ADDRESS],
        ['v4', 'Squads V4', SQUADS_V4_ADDRESS],
    ] as const)('should show the Squads program of a %s vault', (version, programName, programAddress) => {
        mockVaultLookup({ isSquad: true, multisig: MULTISIG, version });

        render(<ProgramMultisigCard data={PROGRAM_DATA} />);

        expect(screen.getByText(programName)).toBeInTheDocument();
        expect(screen.getByText(programAddress)).toBeInTheDocument();
    });

    it('should show that multisig information is not available when the vault check finds no vault', () => {
        mockVaultLookup(null);

        render(<ProgramMultisigCard data={PROGRAM_DATA} />);

        expect(
            screen.getByText('Squads multisig information is not available for this upgrade authority'),
        ).toBeInTheDocument();
        expect(screen.queryByText('Squads V3')).not.toBeInTheDocument();
        expect(useSquadsMultisig).not.toHaveBeenCalled();
    });

    it('should show the approval threshold as unavailable when the multisig account cannot be read', () => {
        vi.mocked(useSquadsMultisig).mockReturnValue({ data: null } as ReturnType<typeof useSquadsMultisig>);

        render(<ProgramMultisigCard data={PROGRAM_DATA} />);

        expect(screen.getByText('Unavailable')).toBeInTheDocument();
    });

    it('should show the approval threshold as unavailable when the multisig account fetch fails', () => {
        vi.mocked(useSquadsMultisig).mockReturnValue({
            data: undefined,
            error: new Error('Squads v4 multisig account is not owned by the Squads v4 program'),
        } as ReturnType<typeof useSquadsMultisig>);

        render(<ProgramMultisigCard data={PROGRAM_DATA} />);

        expect(screen.getByText('Unavailable')).toBeInTheDocument();
    });

    it('should show the approval threshold as unavailable when no Squads IDL loads', () => {
        idlState.idls = [];

        render(<ProgramMultisigCard data={PROGRAM_DATA} />);

        expect(screen.getByText('Unavailable')).toBeInTheDocument();
    });

    it('should keep the approval threshold loading while the Squads IDL loads', () => {
        idlState.idls = undefined;

        render(<ProgramMultisigCard data={PROGRAM_DATA} />);

        expect(screen.getByText('Multisig Approval Threshold')).toBeInTheDocument();
        expect(screen.queryByText('Unavailable')).not.toBeInTheDocument();
    });

    it('should decode the multisig with the IDL from the Anchor IDL account over the PMP IDL', () => {
        idlState.idls = [
            {
                idl: namedIdl('pmp_program'),
                idlAddress: undefined,
                source: IdlVariant.ProgramMetadata,
                standard: 'Anchor',
            },
            anchorIdlAccount('anchor_program'),
        ];

        render(<ProgramMultisigCard data={PROGRAM_DATA} />);

        expect(vi.mocked(useSquadsMultisig).mock.lastCall?.[0]?.anchorProgram?.idl.metadata.name).toBe('anchorProgram');
    });

    it('should build no Program when the only Anchor IDL is the PMP IDL', () => {
        idlState.idls = [
            {
                idl: namedIdl('pmp_program'),
                idlAddress: undefined,
                source: IdlVariant.ProgramMetadata,
                standard: 'Anchor',
            },
        ];

        render(<ProgramMultisigCard data={PROGRAM_DATA} />);

        expect(vi.mocked(useSquadsMultisig).mock.lastCall?.[0]?.anchorProgram).toBeNull();
    });
});

function mockVaultLookup(vault: SquadsVault | null) {
    vi.mocked(useSquadsMultisigLookup).mockReturnValue({ data: vault } as ReturnType<typeof useSquadsMultisigLookup>);
}

function anchorIdlAccount(name: string): NonNullable<ProgramIdls['idls']>[number] {
    return { idl: namedIdl(name), idlAddress: undefined, source: IdlVariant.Anchor, standard: 'Anchor' };
}

function namedIdl(name: string): AnchorIdl {
    return { ...anchorModernIdl, metadata: { ...anchorModernIdl.metadata, name } } as unknown as AnchorIdl;
}
