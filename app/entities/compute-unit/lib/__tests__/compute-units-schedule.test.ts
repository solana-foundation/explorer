import { gen } from '@__fixtures__/gen';
import { makeBlockTransaction } from '@entities/block-data/__fixtures__/block-builders';
import { address, getBase58Decoder } from '@solana/kit';
import { PublicKey } from '@solana/web3.js';
import {
    COMPUTE_BUDGET_PROGRAM_ADDRESS,
    getSetComputeUnitLimitInstruction,
    getSetComputeUnitPriceInstruction,
} from '@solana-program/compute-budget';
import { STAKE_PROGRAM_ADDRESS } from '@solana-program/stake';
import { SYSTEM_PROGRAM_ADDRESS } from '@solana-program/system';
import { Cluster } from '@utils/cluster';

import {
    estimateRequestedComputeUnitsForParsedTransaction,
    getRequestedComputeUnits,
    getReservedComputeUnits,
} from '../compute-units-schedule';

const NON_BUILTIN_PROGRAM_ADDRESS = gen.address(2);
const BASE58_DECODER = getBase58Decoder();
const SET_COMPUTE_UNIT_PRICE_DATA = new Uint8Array(getSetComputeUnitPriceInstruction({ microLamports: 1 }).data);

describe('getReservedComputeUnits', () => {
    it.each([
        { cluster: Cluster.Mainnet, gateEpoch: 758n, name: 'mainnet-beta' },
        { cluster: Cluster.Devnet, gateEpoch: 842n, name: 'devnet' },
        { cluster: Cluster.Testnet, gateEpoch: 750n, name: 'testnet' },
    ])('should apply the $name gate epoch to a builtin', ({ cluster, gateEpoch }) => {
        expect(getReservedComputeUnits({ cluster, epoch: gateEpoch - 1n, programId: SYSTEM_PROGRAM_ADDRESS })).toBe(
            200_000,
        );
        expect(getReservedComputeUnits({ cluster, epoch: gateEpoch, programId: SYSTEM_PROGRAM_ADDRESS })).toBe(3_000);
    });

    it('should apply the newest schedule on a custom cluster', () => {
        expect(getReservedComputeUnits({ cluster: Cluster.Custom, programId: SYSTEM_PROGRAM_ADDRESS })).toBe(3_000);
    });

    it('should reserve the default cu for a program id that is not valid base58', () => {
        expect(getReservedComputeUnits({ cluster: Cluster.Mainnet, epoch: 1000n, programId: 'not-base58' })).toBe(
            200_000,
        );
    });
});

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

describe('estimateRequestedComputeUnitsForParsedTransaction', () => {
    it('should replace the summed reserves with the limit a compute budget instruction sets', () => {
        const transaction = makeWeb3ParsedTransaction([
            { data: new Uint8Array([1]), programAddress: SYSTEM_PROGRAM_ADDRESS },
            {
                data: new Uint8Array(getSetComputeUnitLimitInstruction({ units: 300_000 }).data),
                programAddress: COMPUTE_BUDGET_PROGRAM_ADDRESS,
            },
        ]);

        expect(estimateRequestedComputeUnitsForParsedTransaction(transaction, 1000n, Cluster.Mainnet)).toBe(300_000);
    });

    it('should add the compute budget reserve when its instruction data is empty', () => {
        const transaction = makeWeb3ParsedTransaction([
            { data: new Uint8Array(), programAddress: COMPUTE_BUDGET_PROGRAM_ADDRESS },
        ]);

        expect(estimateRequestedComputeUnitsForParsedTransaction(transaction, 1000n, Cluster.Mainnet)).toBe(3_000);
    });

    it.each([
        { epoch: 841n, expected: 400_000 },
        { epoch: 842n, expected: 203_000 },
    ])('should sum the devnet reserves of each program at epoch $epoch', ({ epoch, expected }) => {
        const transaction = makeWeb3ParsedTransaction([
            { data: new Uint8Array([1]), programAddress: SYSTEM_PROGRAM_ADDRESS },
            { data: new Uint8Array([1]), programAddress: NON_BUILTIN_PROGRAM_ADDRESS },
        ]);

        expect(estimateRequestedComputeUnitsForParsedTransaction(transaction, epoch, Cluster.Devnet)).toBe(expected);
    });

    it('should cap the summed reserves at the runtime maximum', () => {
        const transaction = makeWeb3ParsedTransaction(
            Array.from({ length: 10 }, () => ({
                data: new Uint8Array([1]),
                programAddress: NON_BUILTIN_PROGRAM_ADDRESS,
            })),
        );

        expect(estimateRequestedComputeUnitsForParsedTransaction(transaction, 1000n, Cluster.Mainnet)).toBe(1_400_000);
    });

    it('should reserve nothing for SetComputeUnitPrice before SIMD-0170 and the minimal units after it', () => {
        const parsedTransaction = {
            message: {
                instructions: [
                    {
                        accounts: [],
                        data: BASE58_DECODER.decode(SET_COMPUTE_UNIT_PRICE_DATA),
                        programId: new PublicKey(COMPUTE_BUDGET_PROGRAM_ADDRESS),
                    },
                    {
                        parsed: { info: {}, type: 'transfer' },
                        program: 'system',
                        programId: new PublicKey(SYSTEM_PROGRAM_ADDRESS),
                    },
                ],
            },
        };

        expect(estimateRequestedComputeUnitsForParsedTransaction(parsedTransaction, 757n, Cluster.Mainnet)).toBe(
            200_000,
        );
        expect(estimateRequestedComputeUnitsForParsedTransaction(parsedTransaction, 758n, Cluster.Mainnet)).toBe(6_000);
    });
});

function makeWeb3ParsedTransaction(instructions: { data: Uint8Array; programAddress: string }[]) {
    return {
        message: {
            instructions: instructions.map(({ data, programAddress }) => ({
                accounts: [],
                data: BASE58_DECODER.decode(data),
                programId: new PublicKey(programAddress),
            })),
        },
    };
}
