import { DEFAULT_RPC_URL } from '@__fixtures__/gen';
import { parseProgramLogs } from '@entities/program-logs';
import type { NamedInstruction } from '@entities/transaction-data';
import { fromMessageBytes, type ParsedTransaction, type RawInstruction } from '@explorer/parsers/transaction';
import { ComputeBudgetProgram, SystemProgram } from '@solana/web3.js';
import { render } from '@testing-library/react';
import { Cluster } from '@utils/cluster';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
    createV1TransactionBytes,
    createWeb3TransactionBytes,
} from '@/app/entities/transaction-data/__fixtures__/wire-transactions';
import type { SimulationResult } from '@/app/features/instruction-simulation/lib/simulate-transaction';
import type { SimulationState } from '@/app/features/instruction-simulation/model/use-simulation';
import { parseTransactionBytes } from '@/app/shared/lib/parse-transaction-bytes';

const { CUProfilingCard, ProgramLogs } = vi.hoisted(() => ({
    CUProfilingCard: vi.fn((_props: { instructions: NamedInstruction[] }) => null),
    ProgramLogs: vi.fn((_props: { rows: readonly { status: string }[] }) => null),
}));

vi.mock('@entities/program-logs', async importOriginal => ({
    ...(await importOriginal<typeof import('@entities/program-logs')>()),
    ProgramLogs,
}));
vi.mock('@/app/features/instruction-simulation/ui/BaseSimulatorCUProfilingCard', () => ({
    BaseSimulatorCUProfilingCard: CUProfilingCard,
}));
vi.mock('@entities/idl/@x/transaction-data', () => ({
    useProgramIdlNames: () => ({ idlNames: new Map(), settled: true }),
}));
vi.mock('@providers/cluster', () => ({
    useCluster: () => ({ cluster: Cluster.Devnet, url: DEFAULT_RPC_URL }),
}));

import { InspectorSimulationPanel } from '../InspectorSimulationPanel';

afterEach(() => vi.clearAllMocks());

describe('InspectorSimulationPanel with a simulated transaction', () => {
    it.each([
        { label: 'v1', messageBytes: parseTransactionBytes(createV1TransactionBytes({})).messageBytes },
        { label: 'legacy', messageBytes: parseTransactionBytes(createWeb3TransactionBytes('legacy')).messageBytes },
    ])('should render a finished $label simulation from its transaction', ({ messageBytes }) => {
        const transaction = fromMessageBytes(messageBytes);
        const programAddress = transaction.instructions[0]?.programAddress;

        render(
            <InspectorSimulationPanel
                simulation={simulationOf(transaction, {
                    error: undefined,
                    logs: parseProgramLogs([
                        `Program ${programAddress} invoke [1]`,
                        `Program ${programAddress} success`,
                    ]),
                })}
            />,
        );

        expect(ProgramLogs.mock.lastCall?.[0].rows).toHaveLength(1);
        expect(CUProfilingCard.mock.lastCall?.[0].instructions.map(row => row.programId.toBase58())).toEqual(
            transaction.instructions.map(instruction => instruction.programAddress),
        );
    });

    it('should pair each logged invocation with its instruction in message order', () => {
        const { messageBytes } = parseTransactionBytes(
            createWeb3TransactionBytes('legacy', { computeUnitLimit: 1_000 }),
        );
        const transaction = fromMessageBytes(messageBytes);
        const programAddresses = transaction.instructions.map(instruction => instruction.programAddress);

        render(
            <InspectorSimulationPanel
                simulation={simulationOf(transaction, {
                    error: undefined,
                    logs: parseProgramLogs(
                        programAddresses.flatMap(programAddress => [
                            `Program ${programAddress} invoke [1]`,
                            `Program ${programAddress} success`,
                        ]),
                    ),
                })}
            />,
        );

        expect(programAddresses).toEqual([
            SystemProgram.programId.toBase58(),
            ComputeBudgetProgram.programId.toBase58(),
        ]);
        expect(ProgramLogs.mock.lastCall?.[0].rows.map(row => row.status)).toEqual(['success', 'success']);
        expect(CUProfilingCard.mock.lastCall?.[0].instructions.map(row => row.programId.toBase58())).toEqual(
            programAddresses,
        );
    });

    it('should show the instruction error of a simulation that logged no invocation', () => {
        const transaction = fromMessageBytes(parseTransactionBytes(createWeb3TransactionBytes('legacy')).messageBytes);

        render(
            <InspectorSimulationPanel
                simulation={simulationOf(transaction, {
                    error: 'TransactionError',
                    instructionError: { index: 0, message: 'invalid account data for instruction' },
                    logs: { invocations: [], truncated: false },
                })}
            />,
        );

        expect(ProgramLogs.mock.lastCall?.[0].rows.map(row => row.status)).toEqual(['failed']);
    });
});

function simulationOf(
    transaction: ParsedTransaction<RawInstruction>,
    overrides: Pick<SimulationResult, 'error' | 'logs'> & Partial<Pick<SimulationResult, 'instructionError'>>,
): SimulationState {
    return {
        result: {
            instructionError: undefined,
            outcome: overrides.error
                ? { failedInstructionIndex: overrides.instructionError?.index, status: 'failed' }
                : { status: 'succeeded' },
            solBalanceChanges: undefined,
            tokenBalanceData: undefined,
            transaction,
            unitsConsumed: undefined,
            ...overrides,
        },
        simulate: vi.fn(),
        status: 'done',
    };
}
