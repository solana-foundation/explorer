import { FetchStatus } from '@providers/cache';
import { VersionedMessage } from '@solana/web3.js';
import { render, screen } from '@testing-library/react';
import { ClusterStatus } from '@utils/cluster';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
    createV0LookupTableTransactionBytes,
    createV1TransactionBytes,
    createWeb3TransactionBytes,
} from '@/app/entities/transaction-data/__fixtures__/wire-transactions';
import { useTransactionSizeLimit } from '@/app/features/transaction/model/use-transaction-size-limit';
import { Logger } from '@/app/shared/lib/logger';
import { parseTransactionBytes } from '@/app/shared/lib/parse-transaction-bytes';

import { PermalinkView } from '../InspectorPage';

const V1_READONLY_SIGNER_COUNT_OFFSET = 2;
const TX_SLOT = 312_456_789;
const fetchTransaction = vi.fn();
let cacheEntry: ReturnType<typeof makeEntry> | undefined;
let clusterStatus: ClusterStatus = ClusterStatus.Connected;

vi.mock('@providers/transactions/raw', () => ({
    useFetchRawTransaction: () => fetchTransaction,
    useRawTransactionDetails: () => cacheEntry,
}));
// PermalinkView gates its fetch on the cluster being connected; drive that status per test.
vi.mock('@/app/providers/cluster', () => ({
    useCluster: () => ({ status: clusterStatus }),
}));
vi.mock('next/navigation', () => import('@/app/__tests__/next-navigation'));
// The v1 tests render LoadedView; stub its data-fetching children so the overview card —
// the part under test — renders without providers.
vi.mock('@providers/accounts', () => ({
    useAddressLookupTables: (addresses: string[]) => addresses.map(() => undefined),
    useFetchAccountInfo: () => vi.fn(),
}));
// LoadedView owns the simulation and builds a Connection eagerly; stub the hook so these overview-only
// tests don't need a live cluster URL. Idle status keeps the token-balance rows and gated tabs off.
vi.mock('@/app/features/instruction-simulation/model/use-simulation', () => ({
    useSimulation: () => ({ simulate: vi.fn(), status: 'idle' }),
}));
vi.mock('@entities/instruction-intent', () => ({
    InstructionIntentList: () => <div data-testid="instruction-intent-list" />,
}));
vi.mock('../AccountsCard', () => ({
    AccountsCard: () => <div data-testid="accounts-card" />,
}));
vi.mock('../AddressTableLookupsCard', () => ({
    AddressTableLookupsCard: () => <div data-testid="atl-card" />,
}));
vi.mock('../InstructionsSection', () => ({
    InstructionsSection: () => <div data-testid="instructions-section" />,
}));
vi.mock('../SignaturesCard', () => ({
    TransactionSignatures: () => <div data-testid="signatures-card" />,
}));
vi.mock('../AddressWithContext', () => ({
    AddressWithContext: () => <div />,
    createFeePayerValidator: () => () => undefined,
}));
vi.mock('@/app/features/transaction/model/use-transaction-size-limit', async () => {
    const { transactionSizeLimit } = await import('@explorer/parsers/transaction');
    return {
        useTransactionSizeLimit: vi.fn((raw: Uint8Array) => transactionSizeLimit(raw, { isSimd0742Active: false })),
    };
});

// Minimal stand-in for a decoded raw tx; only the fields PermalinkView reads.
function makeEntry(raw: unknown, status = FetchStatus.Fetched) {
    return { data: { raw }, status };
}

beforeEach(() => {
    fetchTransaction.mockReset();
    vi.mocked(useTransactionSizeLimit).mockReset();
    cacheEntry = undefined;
    clusterStatus = ClusterStatus.Connected;
});
afterEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
});

const props = { reset: () => {}, showTokenBalanceChanges: false, signature: 'sig' };
const renderView = () => render(<PermalinkView {...props} />);

function entry(wireBytes: Uint8Array) {
    const { messageBytes } = parseTransactionBytes(wireBytes);
    const message = VersionedMessage.deserialize(messageBytes);
    return makeEntry({ message, messageBytes, parsedTransaction: { signatures: [] }, slot: TX_SLOT });
}

function rowValue(label: string): string | null | undefined {
    return screen.getByText(label).nextElementSibling?.textContent;
}

describe('PermalinkView', () => {
    it('should fetch at confirmed commitment on mount', () => {
        renderView();
        expect(fetchTransaction).toHaveBeenCalledWith('sig', 'confirmed');
    });

    it('should not fetch until the cluster is connected', () => {
        // Guards against fetching before the ?cluster= param settles, which would hit the default cluster.
        clusterStatus = ClusterStatus.Connecting;
        renderView();
        expect(fetchTransaction).not.toHaveBeenCalled();
    });

    it('should show "Transaction was not found" when the fetch returns no transaction', () => {
        cacheEntry = makeEntry(null); // Fetched, raw == null
        renderView();
        expect(screen.getByText('Transaction was not found')).toBeInTheDocument();
    });

    it('should show "Failed to fetch transaction" on FetchFailed', () => {
        cacheEntry = makeEntry(undefined, FetchStatus.FetchFailed);
        renderView();
        expect(screen.getByText('Failed to fetch transaction')).toBeInTheDocument();
    });

    it('should show an error card for a v2 transaction', () => {
        cacheEntry = makeEntry({ parsedTransaction: { signatures: [], version: 2 } });

        renderView();

        expect(screen.getByText('The inspector does not support v2 transactions yet')).toBeInTheDocument();
    });

    it('should render a v1 transaction with its resource-limit rows', () => {
        cacheEntry = entry(createV1TransactionBytes({ computeUnitLimit: 300_000, priorityFeeLamports: 50n }));

        renderView();

        expect(screen.getByRole('heading', { name: 'Overview' })).toBeInTheDocument();
        expect(screen.getByText('v1')).toBeInTheDocument();
        expect(screen.getByText('Compute unit limit')).toBeInTheDocument();
        expect(screen.getByText('300,000')).toBeInTheDocument();
        expect(screen.getByText('Priority fee (total)')).toBeInTheDocument();
        expect(screen.getByTestId('instructions-section')).toBeInTheDocument();
    });

    it('should keep the version row and hide the resource-limit rows when the v1 message fails to parse', () => {
        const warn = vi.spyOn(Logger, 'warn').mockImplementation(() => {});
        const { messageBytes } = parseTransactionBytes(createV1TransactionBytes({ computeUnitLimit: 300_000 }));
        messageBytes[V1_READONLY_SIGNER_COUNT_OFFSET] = 1;
        cacheEntry = makeEntry({
            message: VersionedMessage.deserialize(messageBytes),
            messageBytes,
            parsedTransaction: { signatures: [] },
            slot: TX_SLOT,
        });

        renderView();

        expect(screen.getByText('v1')).toBeInTheDocument();
        expect(screen.queryByText('Compute unit limit')).not.toBeInTheDocument();
        expect(warn).toHaveBeenCalledWith('[inspector] Failed to read v1 resource limits', {
            cause: expect.any(Error),
        });
    });

    it('should render the lookups card without reading resource limits for a v0 message with lookup tables', () => {
        const warn = vi.spyOn(Logger, 'warn').mockImplementation(() => {});
        cacheEntry = entry(createV0LookupTableTransactionBytes());
        renderView();

        expect(screen.getByTestId('atl-card')).toBeInTheDocument();
        expect(screen.queryByText('Compute unit limit')).not.toBeInTheDocument();
        expect(warn).not.toHaveBeenCalled();
    });

    it.each([
        { version: 'legacy', wireBytes: createWeb3TransactionBytes('legacy') },
        { version: 'v0', wireBytes: createWeb3TransactionBytes(0) },
        { version: 'v1', wireBytes: createV1TransactionBytes({}) },
    ])('should show the $version transaction version', ({ version, wireBytes }) => {
        cacheEntry = entry(wireBytes);

        renderView();

        expect(rowValue('Transaction Version')).toBe(version);
    });

    it.each([
        { limit: 1232, version: 'legacy', wireBytes: createWeb3TransactionBytes('legacy') },
        { limit: 1232, version: 'v0', wireBytes: createWeb3TransactionBytes(0) },
        { limit: 4096, version: 'v1', wireBytes: createV1TransactionBytes({}) },
    ])('should report the wire size against the $version size limit', ({ limit, wireBytes }) => {
        cacheEntry = entry(wireBytes);

        renderView();

        expect(screen.getByText(`${wireBytes.length} / ${limit} bytes`)).toBeInTheDocument();
    });

    it('should report the wire size against the SIMD-0742 limit when the gate is active', () => {
        vi.mocked(useTransactionSizeLimit).mockReturnValue(8192);
        const wireBytes = createV1TransactionBytes({});
        cacheEntry = entry(wireBytes);

        renderView();

        expect(screen.getByText(`${wireBytes.length} / 8192 bytes`)).toBeInTheDocument();
    });

    it('should read the size limit at the slot that confirmed the transaction', () => {
        cacheEntry = entry(createV1TransactionBytes({}));

        renderView();

        expect(useTransactionSizeLimit).toHaveBeenLastCalledWith(expect.any(Uint8Array), BigInt(TX_SLOT));
    });

    it('should flag the wire size when it exceeds the gate size limit', () => {
        vi.mocked(useTransactionSizeLimit).mockReturnValue(10);
        const wireBytes = createV1TransactionBytes({});
        cacheEntry = entry(wireBytes);

        renderView();

        expect(screen.getByText(`${wireBytes.length} / 10 bytes`)).toHaveClass('text-dk-warning-on-dark');
    });

    it('should report the wire size without a limit while the SIMD-0742 gate is unread', () => {
        vi.mocked(useTransactionSizeLimit).mockReturnValue(undefined);
        const wireBytes = createV1TransactionBytes({});
        cacheEntry = entry(wireBytes);

        renderView();

        expect(rowValue('Serialized Size / Limit')).toBe(`${wireBytes.length} bytes`);
    });
});
