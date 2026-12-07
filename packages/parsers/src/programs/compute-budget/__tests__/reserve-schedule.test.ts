import { address } from '@solana/kit';
import { COMPUTE_BUDGET_PROGRAM_ADDRESS } from '@solana-program/compute-budget';
import { describe, expect, it } from 'vitest';

import { gen } from '../../../__tests__/gen.js';
import { getReservedComputeUnits } from '../reserve-schedule.js';

describe('getReservedComputeUnits', () => {
    it('should reserve the default cu for a BPF program', () => {
        expect(getReservedComputeUnits({ cluster: 'mainnet-beta', epoch: 1000n, programAddress: gen.address(1) })).toBe(
            200_000,
        );
    });

    it.each([
        { cluster: 'mainnet-beta', epoch: 758n },
        { cluster: 'devnet', epoch: 842n },
        { cluster: 'testnet', epoch: 750n },
    ] as const)(
        'should reserve the minimal cu for a builtin when $cluster reaches SIMD-0170 at epoch $epoch',
        ({ cluster, epoch }) => {
            expect(getReservedComputeUnits({ cluster, epoch, programAddress: gen.systemProgram })).toBe(3_000);
        },
    );

    it.each([
        { cluster: 'mainnet-beta', epoch: 757n },
        { cluster: 'devnet', epoch: 841n },
        { cluster: 'testnet', epoch: 749n },
    ] as const)(
        'should reserve the default cu for a builtin when $cluster is at epoch $epoch, before SIMD-0170',
        ({ cluster, epoch }) => {
            expect(getReservedComputeUnits({ cluster, epoch, programAddress: gen.systemProgram })).toBe(200_000);
        },
    );

    it.each([
        { name: 'System', programAddress: gen.systemProgram },
        { name: 'Compute Budget', programAddress: COMPUTE_BUDGET_PROGRAM_ADDRESS },
        { name: 'BPF Loader Upgradeable', programAddress: address('BPFLoaderUpgradeab1e11111111111111111111111') },
        { name: 'BPF Loader Deprecated', programAddress: address('BPFLoader1111111111111111111111111111111111') },
        { name: 'BPF Loader', programAddress: address('BPFLoader2111111111111111111111111111111111') },
        { name: 'Loader v4', programAddress: address('LoaderV411111111111111111111111111111111111') },
        { name: 'Keccak Secp256k1', programAddress: address('KeccakSecp256k11111111111111111111111111111') },
        { name: 'Ed25519 Signature Verify', programAddress: address('Ed25519SigVerify111111111111111111111111111') },
    ])('should reserve the minimal cu for the $name builtin once SIMD-0170 is active', ({ programAddress }) => {
        expect(getReservedComputeUnits({ cluster: 'mainnet-beta', epoch: 758n, programAddress })).toBe(3_000);
    });

    it('should reserve the default cu for Secp256r1, which is not a builtin', () => {
        expect(
            getReservedComputeUnits({
                cluster: 'mainnet-beta',
                epoch: 758n,
                programAddress: address('Secp256r1SigVerify1111111111111111111111111'),
            }),
        ).toBe(200_000);
    });

    it('should reserve no cu for a Compute Budget instruction before SIMD-0170', () => {
        expect(
            getReservedComputeUnits({
                cluster: 'mainnet-beta',
                epoch: 757n,
                programAddress: COMPUTE_BUDGET_PROGRAM_ADDRESS,
            }),
        ).toBe(0);
    });

    it.each([
        { name: 'Stake', programAddress: gen.stakeProgram },
        { name: 'Address Lookup Table', programAddress: gen.addressLookupTableProgram },
        { name: 'Vote', programAddress: gen.voteProgram },
    ])('should reserve the default cu for $name before SIMD-0170', ({ programAddress }) => {
        expect(getReservedComputeUnits({ cluster: 'mainnet-beta', epoch: 757n, programAddress })).toBe(200_000);
    });

    it.each([
        { cluster: 'mainnet-beta', epoch: 823n, name: 'Stake', programAddress: gen.stakeProgram },
        { cluster: 'devnet', epoch: 917n, name: 'Stake', programAddress: gen.stakeProgram },
        { cluster: 'testnet', epoch: 813n, name: 'Stake', programAddress: gen.stakeProgram },
        {
            cluster: 'mainnet-beta',
            epoch: 762n,
            name: 'Address Lookup Table',
            programAddress: gen.addressLookupTableProgram,
        },
        { cluster: 'devnet', epoch: 849n, name: 'Address Lookup Table', programAddress: gen.addressLookupTableProgram },
        {
            cluster: 'testnet',
            epoch: 756n,
            name: 'Address Lookup Table',
            programAddress: gen.addressLookupTableProgram,
        },
        { cluster: 'mainnet-beta', epoch: 999n, name: 'Vote', programAddress: gen.voteProgram },
        { cluster: 'devnet', epoch: 1084n, name: 'Vote', programAddress: gen.voteProgram },
        { cluster: 'testnet', epoch: 977n, name: 'Vote', programAddress: gen.voteProgram },
    ] as const)(
        'should move $name from the minimal to the default cu at epoch $epoch on $cluster',
        ({ cluster, epoch, programAddress }) => {
            expect(getReservedComputeUnits({ cluster, epoch: epoch - 1n, programAddress })).toBe(3_000);
            expect(getReservedComputeUnits({ cluster, epoch, programAddress })).toBe(200_000);
        },
    );

    it.each([
        { cluster: 'mainnet-beta', epoch: 758n },
        { cluster: 'devnet', epoch: 842n },
        { cluster: 'testnet', epoch: 750n },
    ] as const)(
        'should reserve the default cu for Config when $cluster reaches SIMD-0170 at epoch $epoch',
        ({ cluster, epoch }) => {
            expect(getReservedComputeUnits({ cluster, epoch, programAddress: gen.configProgram })).toBe(200_000);
        },
    );

    it.each([
        { name: 'Stake', programAddress: gen.stakeProgram },
        { name: 'Config', programAddress: gen.configProgram },
        { name: 'Address Lookup Table', programAddress: gen.addressLookupTableProgram },
        { name: 'Vote', programAddress: gen.voteProgram },
    ])('should reserve the default cu for $name on a custom cluster', ({ programAddress }) => {
        expect(getReservedComputeUnits({ cluster: 'custom', programAddress })).toBe(200_000);
    });

    it('should treat every feature gate as active on a custom cluster', () => {
        expect(getReservedComputeUnits({ cluster: 'custom', programAddress: gen.systemProgram })).toBe(3_000);
    });

    it('should reserve the default cu for a builtin when the epoch is absent', () => {
        expect(getReservedComputeUnits({ cluster: 'mainnet-beta', programAddress: gen.systemProgram })).toBe(200_000);
    });
});
