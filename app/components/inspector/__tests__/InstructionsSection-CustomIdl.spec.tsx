import { gen } from '@__fixtures__/gen';
import { customIdlStorage } from '@entities/idl/api/custom-idl-storage';
import anchorModernIdl from '@entities/idl/mocks/anchor/anchor-0.30.1-devi51mZmdwUJGU9hjN27vEz64Gps7uUefqxg27EAtH.json';
import codamaPmpIdl from '@entities/idl/mocks/codama/codama-1.0.0-ProgM6JCCvbYkfKqJYHePx4xxSUSqJp7rh8Lyv7nk7S.json';
import { PMP_ADDRESS } from '@entities/pmp-account/lib/program-address';
import { type MessageV0, PublicKey, TransactionInstruction, TransactionMessage } from '@solana/web3.js';
import {
    Compression,
    DataSource,
    Encoding,
    Format,
    getSetDataInstructionDataEncoder,
} from '@solana-program/program-metadata';
import { render, screen } from '@testing-library/react';
import { createStore, Provider as JotaiProvider } from 'jotai';
import React from 'react';
import { describe, expect, test, vi } from 'vitest';

import { InstructionParserProvider } from '@/app/entities/instruction-parser';
import { AccountsProvider } from '@/app/providers/accounts';
import { ClusterProvider } from '@/app/providers/cluster';
import { ScrollAnchorProvider } from '@/app/providers/scroll-anchor';
import { TransactionsProvider } from '@/app/providers/transactions';
import { instructionParserDispatcher } from '@/app/tx/instruction-parser-dispatcher';

import { InstructionsSection } from '../InstructionsSection';

vi.mock('swr', () => ({
    __esModule: true,
    default: vi.fn(() => ({
        data: undefined,
        error: undefined,
        isLoading: false,
        isValidating: false,
        mutate: vi.fn(),
    })),
}));

vi.mock('swr/immutable', () => ({ __esModule: true, default: vi.fn(() => ({ data: undefined, isLoading: false })) }));

vi.mock('next/navigation', () => ({
    usePathname: vi.fn(() => '/'),
    useRouter: vi.fn(() => ({ push: vi.fn(), replace: vi.fn() })),
    useSearchParams: vi.fn(() => new URLSearchParams()),
}));

vi.mock('next/link', () => ({
    __esModule: true,
    default: ({ children, href }: { children: React.ReactNode; href: string }) => <a href={href}>{children}</a>,
}));

const PAYER = gen.publicKey(0);
const DEVI = new PublicKey(anchorModernIdl.address);

const CREATE_AMM_CONFIG_IX = new TransactionInstruction({
    data: Buffer.from([137, 52, 237, 212, 215, 117, 108, 104, ...new Array(16).fill(0)]),
    keys: [1, 2, 3].map(index => ({ isSigner: false, isWritable: true, pubkey: gen.publicKey(index) })),
    programId: DEVI,
});

describe('Inspector InstructionsSection with a custom IDL', () => {
    test('should decode with the selected custom IDL and show the selector', async () => {
        await storeCustomIdl(DEVI, 'custom');
        renderSection(CREATE_AMM_CONFIG_IX);

        expect(await screen.findByText('Create Amm Config', { exact: false })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'IDL: Custom' })).toBeInTheDocument();
    });

    test('should decode a Program Metadata instruction with the selected custom IDL, not the PMP card', async () => {
        const address = new PublicKey(PMP_ADDRESS).toBase58();
        await customIdlStorage.put({
            programAddress: address,
            value: JSON.stringify({ idl: codamaPmpIdl, origin: { kind: 'pasted' }, selected: 'custom' }),
        });
        const data = getSetDataInstructionDataEncoder().encode({
            compression: Compression.None,
            data: new TextEncoder().encode('{"name":"company"}'),
            dataSource: DataSource.Direct,
            encoding: Encoding.Utf8,
            format: Format.Json,
        }) as Uint8Array;
        renderSection(
            new TransactionInstruction({
                data: Buffer.from(data),
                keys: [2, 3].map(index => ({ isSigner: false, isWritable: true, pubkey: gen.publicKey(index) })),
                programId: new PublicKey(PMP_ADDRESS),
            }),
        );

        expect(await screen.findByText('Utf8')).toBeInTheDocument();
        expect(screen.queryByText('Data Hash')).not.toBeInTheDocument();
    });
});

function storeCustomIdl(programId: PublicKey, selected: string) {
    const address = programId.toBase58();
    return customIdlStorage.put({
        programAddress: address,
        value: JSON.stringify({ idl: { ...anchorModernIdl, address }, origin: { kind: 'pasted' }, selected }),
    });
}

function renderSection(ix: TransactionInstruction) {
    return render(
        <JotaiProvider store={createStore()}>
            <ScrollAnchorProvider>
                <ClusterProvider>
                    <TransactionsProvider>
                        <AccountsProvider>
                            <InstructionParserProvider dispatcher={instructionParserDispatcher}>
                                <InstructionsSection message={buildMessage(ix)} />
                            </InstructionParserProvider>
                        </AccountsProvider>
                    </TransactionsProvider>
                </ClusterProvider>
            </ScrollAnchorProvider>
        </JotaiProvider>,
    );
}

function buildMessage(ix: TransactionInstruction): MessageV0 {
    return new TransactionMessage({
        instructions: [ix],
        payerKey: PAYER,
        recentBlockhash: PublicKey.default.toBase58(),
    }).compileToV0Message();
}
