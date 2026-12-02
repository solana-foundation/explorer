import { gen } from '@__fixtures__/gen';
import { type AnchorIdl, IdlVariant, type ProgramIdls } from '@entities/idl';
import anchorModernIdl from '@entities/idl/mocks/anchor/anchor-0.30.1-devi51mZmdwUJGU9hjN27vEz64Gps7uUefqxg27EAtH.json';
import { useSquadsMultisig, useSquadsMultisigLookup } from '@entities/squads-multisig';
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

const PROGRAM_DATA: UpgradeableLoaderAccountData = {
    parsed: { info: { programData: PublicKey.default }, type: 'program' },
    program: 'bpf-upgradeable-loader',
};

describe('ProgramMultisigCard', () => {
    beforeEach(() => {
        vi.mocked(useSquadsMultisig)
            .mockClear()
            .mockReturnValue({ data: undefined } as ReturnType<typeof useSquadsMultisig>);
        vi.mocked(useSquadsMultisigLookup).mockReturnValue({ data: null } as ReturnType<
            typeof useSquadsMultisigLookup
        >);
    });

    it('should show the upgrade authority as the multisig vault', () => {
        const vault = gen.publicKey(1);
        vi.mocked(useSquadsMultisigLookup).mockReturnValue({
            data: { isSquad: true, multisig: gen.address(2), version: 'v4' },
        } as ReturnType<typeof useSquadsMultisigLookup>);

        render(
            <ProgramMultisigCard
                data={{
                    ...PROGRAM_DATA,
                    programData: { authority: vault, data: ['', 'base64'], slot: 0 },
                }}
            />,
        );

        expect(screen.getByText('Multisig Vault')).toBeInTheDocument();
        expect(screen.getByText(vault.toBase58())).toBeInTheDocument();
    });

    it('should not show a multisig vault when the upgrade authority does not belong to a Squads multisig', () => {
        render(
            <ProgramMultisigCard
                data={{
                    ...PROGRAM_DATA,
                    programData: { authority: gen.publicKey(1), data: ['', 'base64'], slot: 0 },
                }}
            />,
        );

        expect(screen.queryByText('Multisig Vault')).not.toBeInTheDocument();
    });

    it('should show the approval threshold as unavailable when the multisig account cannot be read', () => {
        vi.mocked(useSquadsMultisigLookup).mockReturnValue({
            data: { isSquad: true, multisig: gen.address(2), version: 'v4' },
        } as ReturnType<typeof useSquadsMultisigLookup>);
        vi.mocked(useSquadsMultisig).mockReturnValue({ data: null } as ReturnType<typeof useSquadsMultisig>);

        render(<ProgramMultisigCard data={PROGRAM_DATA} />);

        expect(screen.getByText('Unavailable')).toBeInTheDocument();
    });

    it('should decode the multisig with the IDL from the Anchor IDL account over the PMP IDL', () => {
        idlState.idls = [
            {
                idl: namedIdl('pmp_program'),
                idlAddress: undefined,
                source: IdlVariant.ProgramMetadata,
                standard: 'Anchor',
            },
            { idl: namedIdl('anchor_program'), idlAddress: undefined, source: IdlVariant.Anchor, standard: 'Anchor' },
        ];

        render(<ProgramMultisigCard data={PROGRAM_DATA} />);

        expect(vi.mocked(useSquadsMultisig).mock.lastCall?.[0]?.idl.metadata.name).toBe('anchorProgram');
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

        expect(vi.mocked(useSquadsMultisig).mock.lastCall?.[0]).toBeNull();
    });
});

function namedIdl(name: string): AnchorIdl {
    return { ...anchorModernIdl, metadata: { ...anchorModernIdl.metadata, name } } as unknown as AnchorIdl;
}
