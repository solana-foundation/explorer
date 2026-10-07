import { address } from '@solana/kit';
import { describe, expect, it } from 'vitest';

import { gen } from '../../../__tests__/gen.js';
import { ZK_ELGAMAL_PROOF_PROGRAM_ADDRESS } from '../../zk-elgamal-proof/index.js';
import { getDefaultComputeUnits, getNonMigratingBuiltinComputeUnits, isPrecompile } from '../default-compute-units.js';

describe('getDefaultComputeUnits', () => {
    it.each([
        { name: 'System', program: gen.systemProgram, units: 150 },
        {
            name: 'BPF Loader (deprecated)',
            program: address('BPFLoader1111111111111111111111111111111111'),
            units: 1_140,
        },
        { name: 'BPF Loader 2', program: address('BPFLoader2111111111111111111111111111111111'), units: 570 },
        { name: 'Upgradeable Loader', program: address('BPFLoaderUpgradeab1e11111111111111111111111'), units: 2_370 },
        { name: 'Compute Budget', program: address('ComputeBudget111111111111111111111111111111'), units: 150 },
        { name: 'Loader v4', program: address('LoaderV411111111111111111111111111111111111'), units: 2_000 },
        { name: 'Vote', program: gen.voteProgram, units: 2_100 },
        { name: 'Address Lookup Table', program: address('AddressLookupTab1e1111111111111111111111111'), units: 750 },
        { name: 'Config', program: address('Config1111111111111111111111111111111111111'), units: 450 },
        { name: 'Stake', program: address('Stake11111111111111111111111111111111111111'), units: 750 },
    ])('should report $units cu for the $name program', ({ program, units }) => {
        expect(getDefaultComputeUnits(program)).toBe(units);
    });

    it('should report undefined for a program with no default cu', () => {
        expect(getDefaultComputeUnits(gen.address(1))).toBeUndefined();
    });

    it('should report the ZK ElGamal Proof cost of the instruction named by the first data byte', () => {
        expect(getDefaultComputeUnits(ZK_ELGAMAL_PROOF_PROGRAM_ADDRESS, new Uint8Array([6]))).toBe(111_000);
    });

    it('should report undefined for a ZK ElGamal Proof instruction without data', () => {
        expect(getDefaultComputeUnits(ZK_ELGAMAL_PROOF_PROGRAM_ADDRESS)).toBeUndefined();
    });

    it('should report undefined for an unknown ZK ElGamal Proof instruction', () => {
        expect(getDefaultComputeUnits(ZK_ELGAMAL_PROOF_PROGRAM_ADDRESS, new Uint8Array([13]))).toBeUndefined();
    });
});

describe('getNonMigratingBuiltinComputeUnits', () => {
    it('should report the cost of a non-migrating builtin', () => {
        expect(getNonMigratingBuiltinComputeUnits(gen.voteProgram)).toBe(2_100);
    });

    it('should report undefined for a migrated builtin', () => {
        expect(
            getNonMigratingBuiltinComputeUnits(address('Stake11111111111111111111111111111111111111')),
        ).toBeUndefined();
    });
});

describe('isPrecompile', () => {
    it.each([
        'Ed25519SigVerify111111111111111111111111111',
        'KeccakSecp256k11111111111111111111111111111',
        'Secp256r1SigVerify1111111111111111111111111',
    ])('should be true for %s', programAddress => {
        expect(isPrecompile(address(programAddress))).toBe(true);
    });

    it('should be false for a builtin', () => {
        expect(isPrecompile(gen.systemProgram)).toBe(false);
    });
});
