import type { Address } from '@solana/kit';
import { COMPUTE_BUDGET_PROGRAM_ADDRESS } from '@solana-program/compute-budget';

/** Cluster names the schedule is keyed by. `'custom'` is extra: it has no activation history to read. */
export type ScheduleCluster = 'custom' | 'devnet' | 'mainnet-beta' | 'testnet';

export const MAX_COMPUTE_UNITS = 1_400_000;

const DEFAULT_COMPUTE_UNITS = 200_000;
const MINIMAL_BUILTIN_COMPUTE_UNITS = 3_000;

/** A runtime feature gate. Each activation epoch comes from the `activated_at` slot of the feature account. */
type FeatureGate = {
    readonly activationEpochs: Readonly<Record<Exclude<ScheduleCluster, 'custom'>, bigint>>;
    readonly featureAccount: string;
};

/**
 * SIMD-0170: each builtin instruction reserves {@link MINIMAL_BUILTIN_COMPUTE_UNITS}.
 * https://github.com/solana-foundation/solana-improvement-documents/blob/1974773ff2279699b534e41934248c40a1413bfa/proposals/0170-builtin-instruction-cost-and-budget.md
 */
const RESERVE_MINIMAL_CUS_FOR_BUILTIN_INSTRUCTIONS: FeatureGate = {
    activationEpochs: { 'mainnet-beta': 758n, devnet: 842n, testnet: 750n },
    featureAccount: 'C9oAhLxDBm3ssWtJx1yBGzPY55r2rArHmN1pbQn6HogH',
};

/**
 * SIMD-0140: the Config program moves to Core BPF.
 * https://github.com/solana-foundation/solana-improvement-documents/blob/1974773ff2279699b534e41934248c40a1413bfa/proposals/0140-migrate-config-to-core-bpf.md
 */
const MIGRATE_CONFIG_PROGRAM_TO_CORE_BPF: FeatureGate = {
    activationEpochs: { 'mainnet-beta': 753n, devnet: 817n, testnet: 746n },
    featureAccount: '2Fr57nzzkLYXW695UdDxDeR5fhnZWSttZeZYemrnpGFV',
};

/**
 * SIMD-0128: the Address Lookup Table program moves to Core BPF.
 * https://github.com/solana-foundation/solana-improvement-documents/blob/1974773ff2279699b534e41934248c40a1413bfa/proposals/0128-migrate-address-lookup-table-to-core-bpf.md
 */
const MIGRATE_ADDRESS_LOOKUP_TABLE_PROGRAM_TO_CORE_BPF: FeatureGate = {
    activationEpochs: { 'mainnet-beta': 762n, devnet: 849n, testnet: 756n },
    featureAccount: 'C97eKZygrkU4JxJsZdjgbUY7iQR7rKTr4NyDWo2E5pRm',
};

/**
 * SIMD-0196: the Stake program moves to Core BPF.
 * https://github.com/solana-foundation/solana-improvement-documents/blob/1974773ff2279699b534e41934248c40a1413bfa/proposals/0196-migrate-stake-to-core-bpf.md
 */
const MIGRATE_STAKE_PROGRAM_TO_CORE_BPF: FeatureGate = {
    activationEpochs: { 'mainnet-beta': 823n, devnet: 917n, testnet: 813n },
    featureAccount: '6M4oQ6eXneVhtLoiAr4yRYQY43eVLjrKbiDZDJc892yk',
};

/**
 * SIMD-0387: removes the Vote program from builtin cost modeling.
 * https://github.com/solana-foundation/solana-improvement-documents/blob/1974773ff2279699b534e41934248c40a1413bfa/proposals/0387-bls-pubkey-management-in-vote-account.md
 * The SIMD lists a different feature key. The runtime gates on the Agave key:
 * https://github.com/anza-xyz/agave/blob/1e809a7adad6b413f70c3e2171ab7a89b4fa9e87/feature-set/src/lib.rs#L1465-L1467
 */
const BLS_PUBKEY_MANAGEMENT_IN_VOTE_ACCOUNT: FeatureGate = {
    activationEpochs: { 'mainnet-beta': 999n, devnet: 1084n, testnet: 977n },
    featureAccount: 'AnAP9zPV4KL7czAPQbFhpDKV2tx7g4UGNbK9wvXwjaRo',
};

/**
 * Builtins that reserve {@link MINIMAL_BUILTIN_COMPUTE_UNITS} once SIMD-0170 is active.
 * Mirrors Agave `NON_MIGRATING_BUILTINS_COSTS`.
 */
const NON_MIGRATING_BUILTINS: readonly string[] = [
    // System Program
    '11111111111111111111111111111111',
    COMPUTE_BUDGET_PROGRAM_ADDRESS,
    // BPF Loader Upgradeable
    'BPFLoaderUpgradeab1e11111111111111111111111',
    // BPF Loader Deprecated
    'BPFLoader1111111111111111111111111111111111',
    // BPF Loader
    'BPFLoader2111111111111111111111111111111111',
    // Loader v4
    'LoaderV411111111111111111111111111111111111',
    // Keccak Secp256k1
    'KeccakSecp256k11111111111111111111111111111',
    // Ed25519 Signature Verify
    'Ed25519SigVerify111111111111111111111111111',
];

/**
 * After SIMD-0170, builtins that reserve {@link MINIMAL_BUILTIN_COMPUTE_UNITS} until their feature is active.
 * Union of Agave `MIGRATING_BUILTINS_COSTS` across releases:
 * - Stake, Config, Address Lookup Table: https://github.com/anza-xyz/agave/blob/8b11c7d5bf529ed690f4954cb1f96c8be66bb8e8/builtins-default-costs/src/lib.rs#L120-L146
 * - Vote: https://github.com/anza-xyz/agave/blob/1e809a7adad6b413f70c3e2171ab7a89b4fa9e87/builtins-default-costs/src/lib.rs#L94-L106
 */
const MIGRATING_BUILTINS: ReadonlyMap<string, FeatureGate> = new Map([
    ['Stake11111111111111111111111111111111111111', MIGRATE_STAKE_PROGRAM_TO_CORE_BPF],
    // Config migrated before SIMD-0170 on every public cluster. The entry keeps parity with Agave.
    ['Config1111111111111111111111111111111111111', MIGRATE_CONFIG_PROGRAM_TO_CORE_BPF],
    ['AddressLookupTab1e1111111111111111111111111', MIGRATE_ADDRESS_LOOKUP_TABLE_PROGRAM_TO_CORE_BPF],
    // Vote stays a native builtin. Agave applies SIMD-0387 through the migration feature mechanism.
    ['Vote111111111111111111111111111111111111111', BLS_PUBKEY_MANAGEMENT_IN_VOTE_ACCOUNT],
]);

/**
 * Compute units the runtime reserves for one instruction when a legacy or v0 transaction sets no compute unit limit.
 * Mirrors Agave `calculate_default_compute_unit_limit`, which holds the rules after SIMD-0170 at this commit:
 * https://github.com/anza-xyz/agave/blob/1e809a7adad6b413f70c3e2171ab7a89b4fa9e87/compute-budget-instruction/src/compute_budget_instruction_details.rs#L196-L219
 */
export function getReservedComputeUnits({
    cluster,
    epoch = 0n,
    programAddress,
}: {
    cluster: ScheduleCluster;
    epoch?: bigint | undefined;
    programAddress: Address;
}): number {
    if (!isFeatureActive(RESERVE_MINIMAL_CUS_FOR_BUILTIN_INSTRUCTIONS, cluster, epoch)) {
        // Before SIMD-0170 the runtime reserves the default only for instructions outside the Compute Budget program.
        // https://github.com/anza-xyz/agave/blob/8b11c7d5bf529ed690f4954cb1f96c8be66bb8e8/compute-budget-instruction/src/compute_budget_instruction_details.rs#L220-L223
        return programAddress === COMPUTE_BUDGET_PROGRAM_ADDRESS ? 0 : DEFAULT_COMPUTE_UNITS;
    }
    if (NON_MIGRATING_BUILTINS.includes(programAddress)) {
        return MINIMAL_BUILTIN_COMPUTE_UNITS;
    }
    const migrationFeature = MIGRATING_BUILTINS.get(programAddress);
    if (migrationFeature && !isFeatureActive(migrationFeature, cluster, epoch)) {
        return MINIMAL_BUILTIN_COMPUTE_UNITS;
    }
    return DEFAULT_COMPUTE_UNITS;
}

function isFeatureActive(feature: FeatureGate, cluster: ScheduleCluster, epoch: bigint): boolean {
    // A custom cluster has no activation history to read, so the newest rules are the best estimate.
    return cluster === 'custom' || epoch >= feature.activationEpochs[cluster];
}
