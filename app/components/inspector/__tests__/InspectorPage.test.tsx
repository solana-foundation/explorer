/* eslint-disable no-restricted-syntax -- test assertions use RegExp for pattern matching */
import { parseTypedSignatures, typedSignatureToBase58, V2_TRANSACTION_VERSION } from '@explorer/parsers/transaction';
import { type AccountInfo, VersionedMessage } from '@solana/web3.js';
import { generated, PROGRAM_ID } from '@sqds/multisig';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useRouter, useSearchParams } from 'next/navigation';
import useSWR, { type Key } from 'swr';
import { assert, describe, expect, type Mock, test, vi } from 'vitest';

import { readCell, renderWithProviders } from '@/app/__tests__/card-harness';
import * as stubs from '@/app/__tests__/mock-stubs';
import { EDGENET_MIXED_V2_TRANSACTION } from '@/app/entities/transaction-data/__fixtures__/ml-dsa-44';
import {
    createV1TransactionBytes,
    createWeb3TransactionMessage,
} from '@/app/entities/transaction-data/__fixtures__/wire-transactions';
import { fromBase64, toBase64 } from '@/app/shared/lib/bytes';
import { Logger } from '@/app/shared/lib/logger';
import { parseTransactionBytes } from '@/app/shared/lib/parse-transaction-bytes';
import { instructionParserDispatcher } from '@/app/tx/instruction-parser-dispatcher';

import { ADDRESS_TABLE_LOOKUPS_CARD_TITLE } from '../AddressTableLookupsCard';
import { TransactionInspectorPage, vaultMessageToVersionedMessage } from '../InspectorPage';
import { WEB3JS_ONLY_MESSAGE } from './__fixtures__/web3js-only-message';

const V1_READONLY_SIGNER_COUNT_OFFSET = 2;

vi.mock('swr', () => ({
    __esModule: true,
    default: vi.fn(() => ({ data: undefined })),
}));

vi.mock('next/navigation', () => import('@/app/__tests__/next-navigation'));

beforeEach(() => {
    // The page fetches the /api/idl-latest route; an empty payload means no IDL.
    vi.stubGlobal(
        'fetch',
        vi.fn(async () => new Response(JSON.stringify({}), { headers: { 'Content-Type': 'application/json' } })),
    );
});

afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
    vi.restoreAllMocks();
});

describe('TransactionInspectorPage with Squads Transaction', () => {
    beforeEach(() => {
        vi.useFakeTimers({ shouldAdvanceTime: true });
        setParam('squadsTx', 'ASwDJP5mzxV1dfov2eQz5WAVEy833nwK17VLcjsrZsZf');
    });

    afterEach(() => {
        vi.clearAllTimers();
        vi.useRealTimers();
    });

    test('should render without crashing and load Squads account data', async () => {
        const { renderWithContext, specificAccountKey, squadsAccountInfo } = setup();
        const mockSWR = await import('swr');
        (mockSWR.default as unknown as Mock).mockImplementation((key: Key) => {
            if (Array.isArray(key) && key[0] === specificAccountKey[0] && key[1] === specificAccountKey[1]) {
                return {
                    data: [
                        vaultMessageToVersionedMessage(
                            generated.VaultTransaction.fromAccountInfo(squadsAccountInfo)[0].message,
                        ),
                    ],
                    error: null,
                    isLoading: false,
                };
            }
            return { data: null, error: null, isLoading: true };
        });

        renderWithContext();

        // The Overview card's Fee payer row shows the fee payer address (the address also appears in the
        // Account List, so match all occurrences).
        expect((await screen.findAllByText('F3S4PD17Eo3FyCMropzDLCpBFuQuBmufUVBBdKEHbQFT')).length).toBeGreaterThan(0);
        expect(screen.queryByLabelText(/Inspector input/i)).toBeNull();

        expect(screen.getByText(/Account List/i)).not.toBeNull();
        // The card title splits programName and "Instruction" into separate spans so the
        // programName can truncate independently on mobile; multiple matches are expected.
        expect(screen.getAllByText(/BPF Upgradeable Loader/i).length).toBeGreaterThan(0);
    });

    test('should render when account loading fails', async () => {
        const { renderWithContext, specificAccountKey } = setup();
        const mockSWR = await import('swr');

        (mockSWR.default as unknown as Mock).mockImplementation((key: Key) => {
            if (Array.isArray(key) && key[0] === specificAccountKey[0] && key[1] === specificAccountKey[1]) {
                return {
                    data: null,
                    error: new Error('Failed to load account'),
                    isLoading: false,
                };
            }
            return { data: null, error: null, isLoading: true };
        });

        renderWithContext();

        expect(await screen.findByText(/Error loading Squads transaction/i)).toBeInTheDocument();
    });

    test('should render Squads transaction with lookup table without crashing', async () => {
        const { renderWithContext, specificAccountKey, squadsLookupTableAccountInfo } = setup();
        const mockSWR = await import('swr');

        (mockSWR.default as unknown as Mock).mockImplementation((key: Key) => {
            if (Array.isArray(key) && key[0] === specificAccountKey[0] && key[1] === specificAccountKey[1]) {
                return {
                    data: [
                        vaultMessageToVersionedMessage(
                            generated.VaultTransaction.fromAccountInfo(squadsLookupTableAccountInfo)[0].message,
                        ),
                    ],
                    error: null,
                    isLoading: false,
                };
            }
            return { data: null, error: null, isLoading: true };
        });

        renderWithContext();

        // The Overview card's Fee payer row shows the fee payer address (also present in the Account List).
        expect((await screen.findAllByText('62gRsAdA6dcbf4Frjp7YRFLpFgdGu8emAACcnnREX3L3')).length).toBeGreaterThan(0);
        expect(screen.queryByLabelText(/Inspector input/i)).toBeNull();

        // Note: Instructions section may show LoadingCard if lookup tables aren't fully resolved,
        // but the main transaction data is correctly displayed
        expect(screen.getByText(/Account List/i)).not.toBeNull();
    });

    test('should reset the instruction cards when switching between batch transactions', async () => {
        const { renderWithContext, specificAccountKey } = setup();
        const mockSWR = await import('swr');
        (mockSWR.default as unknown as Mock).mockImplementation((key: Key) => {
            if (Array.isArray(key) && key[0] === specificAccountKey[0] && key[1] === specificAccountKey[1]) {
                return {
                    data: [
                        createWeb3TransactionMessage().compileToV0Message(),
                        VersionedMessage.deserialize(
                            fromBase64(decodeURIComponent(stubs.systemProgramTransferQueryParam)),
                        ),
                    ],
                    error: null,
                    isLoading: false,
                };
            }
            return { data: null, error: null, isLoading: true };
        });

        renderWithContext();

        await waitFor(() => {
            expect(readCell('Transfer Amount (SOL)')).toMatch('0.000000001');
        });
        // A click before the Account List's mount-time fetches settle lands their updates outside act.
        await waitFor(() => expect(screen.queryByText('Loading')).not.toBeInTheDocument());
        await userEvent.click(screen.getByRole('button', { name: 'Raw' }));
        expect(readCell('Transfer Amount (SOL)')).toBe('');

        await userEvent.click(screen.getByRole('button', { name: '2' }));

        await waitFor(() => {
            expect(readCell('Transfer Amount (SOL)')).toMatch('0.005');
        });
    });
});

describe('TransactionInspectorPage with a ?message= param', () => {
    beforeEach(() => {
        vi.mocked(useSWR).mockReturnValue({ data: undefined } as ReturnType<typeof useSWR>);
    });

    test('should render a v1 message in the overview', async () => {
        const { messageBytes } = parseTransactionBytes(
            createV1TransactionBytes({ computeUnitLimit: 300_000, priorityFeeLamports: 50n }),
        );
        setParam('message', encodeURIComponent(toBase64(messageBytes)));

        renderPage({ transactions: false });

        expect(await screen.findByRole('heading', { name: 'Overview' })).toBeInTheDocument();
        expect(screen.queryByLabelText('Inspector input')).toBeNull();
        expect(screen.getByText('v1')).toBeInTheDocument();
        expect(screen.getByText('Compute unit limit')).toBeInTheDocument();
        expect(screen.getByText('300,000')).toBeInTheDocument();
        expect(screen.getByText('Priority fee (total)')).toBeInTheDocument();
        expect(rowValue('Loaded accounts data size limit')).toBe('0');
        expect(rowValue('Heap size')).toBe('32,768');
        expect(screen.getByText('Account List')).toBeInTheDocument();
        // v1 messages carry static accounts only, so neither the lookups card nor the
        // lookup-derived account badges appear.
        expect(screen.queryByText(ADDRESS_TABLE_LOOKUPS_CARD_TITLE)).toBeNull();
        expect(screen.queryByText('Address Table Lookup')).toBeNull();
    });

    test('should render the overview and an instructions error when the v1 header is invalid', async () => {
        vi.spyOn(Logger, 'warn').mockImplementation(() => {});
        const { messageBytes } = parseTransactionBytes(createV1TransactionBytes({}));
        messageBytes[V1_READONLY_SIGNER_COUNT_OFFSET] = 1;
        setParam('message', encodeURIComponent(toBase64(messageBytes)));

        renderPage({ transactions: false });

        expect(await screen.findByRole('heading', { name: 'Overview' })).toBeInTheDocument();
        expect(screen.getByText('v1')).toBeInTheDocument();
        expect(screen.queryByText('Compute unit limit')).toBeNull();
        expect(
            await screen.findByText('Failed to decode the instructions: Message header is invalid'),
        ).toBeInTheDocument();
    });

    test('should drop a signatures param that does not read as v2 signature entries and refresh the URL', async () => {
        const { messageBytes } = parseTransactionBytes(EDGENET_MIXED_V2_TRANSACTION);
        setParams({
            message: encodeURIComponent(toBase64(messageBytes)),
            signatures: encodeURIComponent(JSON.stringify(['abc'])),
        });

        renderPage({ transactions: false });

        expect(await screen.findByRole('heading', { name: 'Overview' })).toBeInTheDocument();
        expect(screen.getByText('v2')).toBeInTheDocument();
        const [refreshedUrl] = vi.mocked(useRouter().push).mock.calls[0] ?? [];
        assert.isDefined(refreshedUrl);
        const refreshedParams = new URL(refreshedUrl, 'http://localhost').searchParams;
        expect(refreshedParams.has('signatures')).toBe(false);
        expect(refreshedParams.has('message')).toBe(true);
    });

    test('should show Valid for both signers of a v2 transaction with an Ed25519 and an ML-DSA-44 signer', async () => {
        setMixedV2TransactionParams(parseTransactionBytes(EDGENET_MIXED_V2_TRANSACTION).messageBytes);

        renderPage({ transactions: false });

        await waitFor(() => expect(signatureValidityTexts()).toEqual(['Valid', 'Valid']), { timeout: 5_000 });
    });

    test('should show Invalid for both signers of a v2 transaction when one message byte changes', async () => {
        const { messageBytes } = parseTransactionBytes(EDGENET_MIXED_V2_TRANSACTION);
        const lastByte = messageBytes.at(-1);
        assert.isDefined(lastByte);
        messageBytes[messageBytes.length - 1] = lastByte ^ 1;
        setMixedV2TransactionParams(messageBytes);

        renderPage({ transactions: false });

        await waitFor(() => expect(signatureValidityTexts()).toEqual(['Invalid', 'Invalid']), { timeout: 5_000 });
    });

    test('should return a message kit cannot decode to the input', async () => {
        setParam('message', toBase64(WEB3JS_ONLY_MESSAGE));

        renderPage({ transactions: false });

        expect(await screen.findByRole('alert')).toHaveTextContent('Transaction could not be decoded.');
        expect(screen.getByLabelText('Inspector input')).toBeInTheDocument();
        expect(screen.queryByRole('heading', { name: 'Overview' })).toBeNull();
    });

    test('should render a SystemProgram::CreateAccount instruction', async () => {
        setParam('message', decodeURIComponent(stubs.systemProgramCreateAccountQueryParam));

        renderPage();

        await waitFor(() => {
            expect(screen.queryByLabelText(/Inspector input/i)).toBeNull();
        });
        await waitFor(() => {
            expect(screen.queryByText(/Loading/i)).toBeNull();
        });
        expect(screen.getByText(/System Program: Create Account/i)).toBeInTheDocument();
        await waitFor(() => {
            expect(readCell('Program')).toMatch(/System Program/);
        });
        expect(readCell('From Address')).toMatch(/paykgcZ547qCd1sm3kBn83t9Fnr2hxM6anLBXhV7Fhn/);
        expect(readCell('New Address')).toMatch(/recvKuUhe9nsQ4QzrW68rTnzFT2S2dGmBKFNRfQB4Lp/);
        expect(readCell('Transfer Amount (SOL)')).toMatch(/0.001/);
        expect(readCell('Allocated Data Size')).toMatch(/100 byte\(s\)/);
        expect(readCell('Assigned Program Id')).toMatch(/Associated Token Program/);
    });

    test('should show the intent list with the instruction count in the overview', async () => {
        setParam('message', decodeURIComponent(stubs.systemProgramCreateAccountQueryParam));

        renderPage();

        expect(await screen.findByTestId('instruction-intent-list')).toBeInTheDocument();
        expect(screen.getByTestId('instruction-intent-list-count')).toHaveTextContent('1 instruction');
    });
});

describe('TransactionInspectorPage with a pasted transaction', () => {
    beforeEach(() => {
        vi.mocked(useSWR).mockReturnValue({ data: undefined } as ReturnType<typeof useSWR>);
    });

    test('should write each v2 signature entry to the URL so that the page reads the same entries back', async () => {
        const { signatures } = parseTransactionBytes(EDGENET_MIXED_V2_TRANSACTION);
        setParams({});

        renderPage({ transactions: false });
        fireEvent.input(await screen.findByLabelText('Inspector input'), {
            target: { value: toBase64(EDGENET_MIXED_V2_TRANSACTION) },
        });

        await waitFor(() => expect(useRouter().replace).toHaveBeenCalled());
        const [writtenUrl] = vi.mocked(useRouter().replace).mock.calls[0] ?? [];
        assert.isDefined(writtenUrl);
        const signaturesParam = new URL(writtenUrl, 'http://localhost').searchParams.get('signatures');
        assert.isNotNull(signaturesParam);
        const writtenStrings = JSON.parse(decodeURIComponent(signaturesParam));
        expect(parseTypedSignatures(writtenStrings, V2_TRANSACTION_VERSION)).toEqual(signatures);
    });
});

function setMixedV2TransactionParams(messageBytes: Uint8Array) {
    const { signatures = [] } = parseTransactionBytes(EDGENET_MIXED_V2_TRANSACTION);
    setParams({
        message: encodeURIComponent(toBase64(messageBytes)),
        signatures: encodeURIComponent(JSON.stringify(signatures.map(entry => entry && typedSignatureToBase58(entry)))),
    });
}

function signatureValidityTexts(): (string | null)[] {
    const [signaturesTable] = screen.getAllByRole('table', { name: 'Signatures' });
    assert.isDefined(signaturesTable);
    return within(signaturesTable)
        .getAllByTestId('signature-validity')
        .map(validity => validity.textContent);
}

function setParam(name: string, value: string) {
    setParams({ [name]: value });
}

function setParams(params: Record<string, string>) {
    vi.mocked(useSearchParams).mockReturnValue(
        new URLSearchParams(params) as unknown as ReturnType<typeof useSearchParams>,
    );
}

function rowValue(label: string): string | null | undefined {
    return screen.getByText(label).nextElementSibling?.textContent;
}

function renderPage(options: { transactions?: boolean } = {}) {
    return renderWithProviders(<TransactionInspectorPage showTokenBalanceChanges={false} />, {
        dispatcher: instructionParserDispatcher,
        ...options,
    });
}

function setup() {
    const renderWithContext = () => renderPage({ transactions: false });
    const specificAccountKey = [
        'squads-proposal',
        'ASwDJP5mzxV1dfov2eQz5WAVEy833nwK17VLcjsrZsZf',
        'https://api.mainnet-beta.solana.com',
    ];

    // From Squads transaction ASwDJP5mzxV1dfov2eQz5WAVEy833nwK17VLcjsrZsZf
    const squadsAccountInfo: AccountInfo<Buffer> = {
        data: Buffer.from(
            'qPqiZFEOos+fErS/xkrbJRCvXG3UbwrUsJlVxCt0e4xgzjQyewfzMULyaPFkYPsCiNMe9FN//udpL5PwKAM/1qdskrvY+9nLCAAAAAAAAAD/AP8AAAAAAQEECAAAANCjHLRKvgiq2AoZK5QSGOfYj5bTGybeyAspA1+XDrVyM90v0fImaE0NQYcSinPuk++6GJEe5cKJZ4w9p0mAYgkJKhPulcQcugimf1rGfo334doRYl4dZBN/j08jgwN/FDCuVi3sTsjyvqU+oP8oI/e92Q78flUtkwuKGo3ug/s7V4efG9ifzqH+b9ldMvB714n0oZVW1d6xudyfhcoWP+0CqPaRToihsOIQFT73Y64rAMK5PRbBJNLAU3oQBIAAAAan1RcZLFxRIYzJTD1K8X9Y2u4Im6H9ROPb2YoAAAAABqfVFxjHdMkoVmOYaR1etoteuKObS21cc1VbIQAAAAABAAAABQcAAAABAgMEBgcABAAAAAMAAAAAAAAA',
            'base64',
        ),
        executable: false,
        lamports: 1000000,
        owner: PROGRAM_ID,
    };

    // From Squads transaction D6zTKhuJdvU4aPcgnJrXhaL3AP54AGQKVaiQkikH7fwH
    const squadsLookupTableAccountInfo: AccountInfo<Buffer> = {
        data: Buffer.from(
            'qPqiZFEOos8bpNmzOFnIgq7HtFDkjs0zoH+RjHiREtlTMLrrxCnOoOcFvY3L4K/GkofeZWEMwteLWwiE+IC8lnd8Ck5flvyb3QQAAAAAAAD+AP8AAAAAAQEFBgAAAEq4mP2n8jYC4uvQ/2riMoE0PhxgqIF66HAqkgBn4/7YWvNmtUiOi7IxoG9Yg+DNwzaHxoGjbIgVzFpOmwEZBmf9dPjWz8/N7PpjzVI1TulkO4Egf8ZYe7WLo0OjhhrzoYQzUnBMSyxrGPE/4v6Xp81WeB65mgEPCx6Nm2doqmmMmJEqbWg9L9Do0t/Tr7QiU2rSPiAV6W0bNxo4qIu+aRNLpsNxnQkq2EAyNB4e5Vx8/7kaTXVN+Y+DEOMrcIenQgEAAAAGCgAAAAABAgMEBQcICQowAAAA9r57/qtrEp4AZc0dAAAAAL9A3h92lHzal8AhXk0xQ6drSpPcsjemGX1gSwpnAfeuAQAAAC2j9Rh4Ufp3UyACH6zJgVGpNk7XhltxlBh5LvHTkFE+AAAAAAUAAAA4LwgHBQ==',
            'base64',
        ),
        executable: false,
        lamports: 1000000,
        owner: PROGRAM_ID,
    };

    return {
        renderWithContext,
        specificAccountKey,
        squadsAccountInfo,
        squadsLookupTableAccountInfo,
    };
}
