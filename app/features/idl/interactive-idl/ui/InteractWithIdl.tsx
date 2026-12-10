import { LoadingCard } from '@components/shared/LoadingCard';
import { useToast } from '@components/shared/ui/sonner/use-toast';
import type { InstructionData, SupportedIdl } from '@entities/idl';
import { useAtomValue } from 'jotai';
import { useCallback, useEffect, useState } from 'react';

import { ExplorerLink } from '@/app/entities/cluster';
import { useWallet } from '@/app/providers/wallet/use-wallet';
import { BaseWarningCard } from '@/app/shared/ui/WarningCard';

import { originalIdlAtom, originalIdlSourceAtom, programIdAtom } from '../model/state-atoms';
import type { ExecutionOptions } from '../model/transaction/types';
import { isEnabled, useInstruction } from '../model/use-instruction';
import type { InstructionCallParams } from '../model/use-instruction-form';
import { useMainnetConfirmation } from '../model/use-mainnet-confirmation';
import { InteractWithIdlView } from './InteractWithIdlView';
import { MainnetWarningDialog } from './MainnetWarningDialog';

export interface InteractWithIdlAnalyticsCallbacks {
    onSectionsExpanded?: (programId?: string, expandedSections?: string[]) => void;
    onTabOpened?: (programId?: string) => void;
    onTransactionConfirmed?: (programId?: string, instructionName?: string, signature?: string) => void;
    onTransactionFailed?: (programId?: string, instructionName?: string, error?: string) => void;
    onTransactionSimulationStart?: (programId?: string, instructionName?: string) => void;
    onTransactionExecutionStart?: (programId?: string, instructionName?: string) => void;
    onWalletConnected?: (programId?: string, walletType?: string) => void;
}

// FIXME: missing Storybook story — uses useWallet + jotai atoms (originalIdlAtom, programIdAtom).
export function InteractWithIdl({
    data: instructions,
    onSectionsExpanded,
    onTabOpened,
    onTransactionConfirmed,
    onTransactionFailed,
    onTransactionSimulationStart,
    onTransactionExecutionStart,
    onWalletConnected,
}: {
    data?: InstructionData[] | undefined;
} & InteractWithIdlAnalyticsCallbacks) {
    const toast = useToast();
    const idl = useAtomValue(originalIdlAtom);
    const progId = useAtomValue(programIdAtom);
    const idlSource = useAtomValue(originalIdlSourceAtom);
    const { canSign, connected, publicKey, walletName } = useWallet();

    const [currentInstruction, setCurrentInstruction] = useState<{
        name: string;
        programId?: string | undefined;
    } | null>(null);
    const [hasTrackedTabOpen, setHasTrackedTabOpen] = useState(false);
    const [hasTrackedWalletConnect, setHasTrackedWalletConnect] = useState(false);

    useEffect(() => {
        if (!hasTrackedTabOpen && progId) {
            onTabOpened?.(progId.toString());
            setHasTrackedTabOpen(true);
        }
    }, [progId, onTabOpened, hasTrackedTabOpen]);

    useEffect(() => {
        if (connected && !hasTrackedWalletConnect && progId) {
            onWalletConnected?.(progId.toString(), walletName);
            setHasTrackedWalletConnect(true);
        }
    }, [connected, progId, walletName, onWalletConnected, hasTrackedWalletConnect]);

    const handleTransactionSuccess = useCallback(
        (txSignature: string) => {
            toast.custom({
                description: (
                    <ExplorerLink path={`/tx/${txSignature}`} className="shrink-0 text-xs" label="View Transaction" />
                ),
                title: 'Transaction is sent',
                type: 'success',
            });

            if (currentInstruction) {
                onTransactionConfirmed?.(currentInstruction.programId, currentInstruction.name, txSignature);
                setCurrentInstruction(null);
            }
        },
        [toast, currentInstruction, onTransactionConfirmed],
    );

    const handleTransactionError = useCallback(
        (error: string, _signature?: string) => {
            toast.custom({ description: error, title: 'Transaction Failed', type: 'error' });

            if (currentInstruction) {
                onTransactionFailed?.(currentInstruction.programId, currentInstruction.name, error);
                setCurrentInstruction(null);
            }
        },
        [toast, currentInstruction, onTransactionFailed],
    );

    const {
        executeInstruction,
        simulateInstruction,
        initializationError,
        status,
        lastExecutionResult,
        lastSimulationResult,
    } = useInstruction({
        enabled: isEnabled({ canSign, idl, programId: progId, publicKey }),
        idl,
        onError: handleTransactionError,
        onSuccess: handleTransactionSuccess,
        programId: progId?.toString(),
    });

    const [lastAction, setLastAction] = useState<'execute' | 'simulate' | null>(null);

    const { requireConfirmation, confirm, cancel, isOpen, hasPendingAction } = useMainnetConfirmation<{
        data: InstructionData;
        params: InstructionCallParams;
    }>();

    const handleExecuteInstruction = useCallback(
        async (data: InstructionData, params: InstructionCallParams, options: ExecutionOptions) => {
            const programIdStr = progId?.toString();

            onTransactionExecutionStart?.(programIdStr, data.name);

            // On mainnet, requireConfirmation opens a dialog and only then runs this callback once the user accepts.
            await requireConfirmation(
                async () => {
                    setLastAction('execute');
                    setCurrentInstruction({ name: data.name, programId: programIdStr });
                    await executeInstruction(data.name, data, params, options);
                },
                { data, params },
            );
        },
        [executeInstruction, requireConfirmation, progId, onTransactionExecutionStart],
    );

    const handleSimulateInstruction = useCallback(
        async (data: InstructionData, params: InstructionCallParams) => {
            const programIdStr = progId?.toString();
            setLastAction('simulate');
            onTransactionSimulationStart?.(programIdStr, data.name);
            await simulateInstruction(data.name, data, params);
        },
        [simulateInstruction, progId, onTransactionSimulationStart],
    );

    if (initializationError) {
        return (
            <BaseWarningCard
                message={`Unable to initialize program for interaction: ${initializationError}`}
                description="You can still view the IDL structure above."
            />
        );
    }

    return !(idl && progId) ? (
        <LoadingCard />
    ) : (
        <>
            <InteractWithIdlView
                instructions={instructions || []}
                idl={idl as SupportedIdl}
                onExecuteInstruction={handleExecuteInstruction}
                onSimulateInstruction={handleSimulateInstruction}
                onSectionsExpanded={expandedSections => {
                    onSectionsExpanded?.(progId?.toString(), expandedSections);
                }}
                status={status}
                lastExecutionResult={lastExecutionResult}
                lastSimulationResult={lastSimulationResult}
                lastAction={lastAction}
            />
            {hasPendingAction && (
                <MainnetWarningDialog
                    isCustomIdl={idlSource === 'custom'}
                    open={isOpen}
                    onOpenChange={open => {
                        if (!open) {
                            cancel();
                        }
                    }}
                    onConfirm={confirm}
                    onCancel={cancel}
                />
            )}
        </>
    );
}
