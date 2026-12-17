import { gen } from '@__fixtures__/gen';
import { makeBlockTransaction } from '@entities/block-data/__fixtures__/block-builders';
import { address } from '@solana/kit';
import { COMPUTE_BUDGET_PROGRAM_ADDRESS, getSetComputeUnitPriceInstruction } from '@solana-program/compute-budget';
import { STAKE_PROGRAM_ADDRESS } from '@solana-program/stake';
import { SYSTEM_PROGRAM_ADDRESS } from '@solana-program/system';
import { Cluster } from '@utils/cluster';

import { getRequestedComputeUnits } from '../compute-units-schedule';

const NON_BUILTIN_PROGRAM_ADDRESS = gen.address(2);
const SET_COMPUTE_UNIT_PRICE_DATA = new Uint8Array(getSetComputeUnitPriceInstruction({ microLamports: 1 }).data);

describe('getRequestedComputeUnits', () => {
    it.each([
        { epoch: 841n, expected: 200_000 },
        { epoch: 842n, expected: 3_000 },
    ])('should apply the devnet builtin gate to a system-only transaction at epoch $epoch', ({ epoch, expected }) => {
        const { parsedTransaction } = makeBlockTransaction({
            message: {
                instructions: [{ programAddressIndex: 1 }],
                staticAccounts: [address(gen.address(1)), SYSTEM_PROGRAM_ADDRESS],
                version: 'legacy',
            },
        });

        expect(getRequestedComputeUnits(parsedTransaction, { cluster: Cluster.Devnet, epoch }).value).toBe(expected);
    });

    it.each([
        { cluster: Cluster.Edgenet, name: 'edgenet' },
        { cluster: Cluster.Custom, name: 'custom' },
    ])('should fall back to the newest rules on $name regardless of epoch', ({ cluster }) => {
        const { parsedTransaction } = makeBlockTransaction({
            message: {
                instructions: [{ programAddressIndex: 1 }],
                staticAccounts: [address(gen.address(1)), SYSTEM_PROGRAM_ADDRESS],
                version: 'legacy',
            },
        });

        expect(getRequestedComputeUnits(parsedTransaction, { cluster, epoch: 841n }).value).toBe(3_000);
    });

    it('should reserve nothing for SetComputeUnitPrice before the gate and the minimal units after it', () => {
        const { parsedTransaction } = makeBlockTransaction({
            message: {
                instructions: [
                    { data: SET_COMPUTE_UNIT_PRICE_DATA, programAddressIndex: 1 },
                    { programAddressIndex: 2 },
                ],
                staticAccounts: [
                    address(gen.address(1)),
                    COMPUTE_BUDGET_PROGRAM_ADDRESS,
                    address(NON_BUILTIN_PROGRAM_ADDRESS),
                ],
                version: 'legacy',
            },
        });

        expect(getRequestedComputeUnits(parsedTransaction, { cluster: Cluster.Mainnet, epoch: 757n }).value).toBe(
            200_000,
        );
        expect(getRequestedComputeUnits(parsedTransaction, { cluster: Cluster.Mainnet, epoch: 758n }).value).toBe(
            203_000,
        );
    });

    it('should reserve the default units for each Stake instruction after the Stake migration', () => {
        const { parsedTransaction } = makeBlockTransaction({
            message: {
                instructions: [
                    { data: SET_COMPUTE_UNIT_PRICE_DATA, programAddressIndex: 1 },
                    { programAddressIndex: 2 },
                    { programAddressIndex: 3 },
                    { programAddressIndex: 3 },
                ],
                staticAccounts: [
                    address(gen.address(1)),
                    COMPUTE_BUDGET_PROGRAM_ADDRESS,
                    SYSTEM_PROGRAM_ADDRESS,
                    STAKE_PROGRAM_ADDRESS,
                ],
                version: 'legacy',
            },
        });

        expect(getRequestedComputeUnits(parsedTransaction, { cluster: Cluster.Mainnet, epoch: 1104n }).value).toBe(
            406_000,
        );
    });
});
