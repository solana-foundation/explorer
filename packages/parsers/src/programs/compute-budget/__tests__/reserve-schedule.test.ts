import { address } from '@solana/kit';
import { COMPUTE_BUDGET_PROGRAM_ADDRESS } from '@solana-program/compute-budget';
import { describe, expect, it } from 'vitest';

import { gen } from '../../../__tests__/gen.js';
import { getReservedComputeUnits } from '../reserve-schedule.js';

const STAKE_PROGRAM_ADDRESS = address('Stake11111111111111111111111111111111111111');
const CONFIG_PROGRAM_ADDRESS = address('Config1111111111111111111111111111111111111');
const ADDRESS_LOOKUP_TABLE_PROGRAM_ADDRESS = address('AddressLookupTab1e1111111111111111111111111');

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
        'should reserve the minimal cu for a builtin when $cluster reaches the gate at epoch $epoch',
        ({ cluster, epoch }) => {
            expect(getReservedComputeUnits({ cluster, epoch, programAddress: gen.systemProgram })).toBe(3_000);
        },
    );

    it.each([
        { cluster: 'mainnet-beta', epoch: 757n },
        { cluster: 'devnet', epoch: 841n },
        { cluster: 'testnet', epoch: 749n },
    ] as const)(
        'should reserve the default cu for a builtin when $cluster is at epoch $epoch, before the gate',
        ({ cluster, epoch }) => {
            expect(getReservedComputeUnits({ cluster, epoch, programAddress: gen.systemProgram })).toBe(200_000);
        },
    );

    it('should reserve no cu for a Compute Budget instruction before the gate', () => {
        expect(
            getReservedComputeUnits({
                cluster: 'mainnet-beta',
                epoch: 757n,
                programAddress: COMPUTE_BUDGET_PROGRAM_ADDRESS,
            }),
        ).toBe(0);
    });

    it('should reserve the minimal cu for a Compute Budget instruction once the gate is active', () => {
        expect(
            getReservedComputeUnits({
                cluster: 'mainnet-beta',
                epoch: 758n,
                programAddress: COMPUTE_BUDGET_PROGRAM_ADDRESS,
            }),
        ).toBe(3_000);
    });

    it.each([
        { cluster: 'mainnet-beta', epoch: 823n, name: 'Stake', programAddress: STAKE_PROGRAM_ADDRESS },
        { cluster: 'devnet', epoch: 917n, name: 'Stake', programAddress: STAKE_PROGRAM_ADDRESS },
        { cluster: 'testnet', epoch: 813n, name: 'Stake', programAddress: STAKE_PROGRAM_ADDRESS },
        {
            cluster: 'mainnet-beta',
            epoch: 762n,
            name: 'Address Lookup Table',
            programAddress: ADDRESS_LOOKUP_TABLE_PROGRAM_ADDRESS,
        },
        {
            cluster: 'devnet',
            epoch: 849n,
            name: 'Address Lookup Table',
            programAddress: ADDRESS_LOOKUP_TABLE_PROGRAM_ADDRESS,
        },
        {
            cluster: 'testnet',
            epoch: 756n,
            name: 'Address Lookup Table',
            programAddress: ADDRESS_LOOKUP_TABLE_PROGRAM_ADDRESS,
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
        'should reserve the default cu for Config when $cluster reaches the gate at epoch $epoch',
        ({ cluster, epoch }) => {
            expect(getReservedComputeUnits({ cluster, epoch, programAddress: CONFIG_PROGRAM_ADDRESS })).toBe(200_000);
        },
    );

    it.each([
        { name: 'Stake', programAddress: STAKE_PROGRAM_ADDRESS },
        { name: 'Config', programAddress: CONFIG_PROGRAM_ADDRESS },
        { name: 'Address Lookup Table', programAddress: ADDRESS_LOOKUP_TABLE_PROGRAM_ADDRESS },
        { name: 'Vote', programAddress: gen.voteProgram },
    ])('should reserve the default cu for $name on a custom cluster', ({ programAddress }) => {
        expect(getReservedComputeUnits({ cluster: 'custom', programAddress })).toBe(200_000);
    });

    it('should apply the newest configuration when the cluster is custom', () => {
        expect(getReservedComputeUnits({ cluster: 'custom', programAddress: gen.systemProgram })).toBe(3_000);
    });

    it('should reserve the default cu for a builtin when the epoch is absent', () => {
        expect(getReservedComputeUnits({ cluster: 'mainnet-beta', programAddress: gen.systemProgram })).toBe(200_000);
    });
});
