import { gen } from '@__fixtures__/gen';
import type { TransactionWithMeta } from '@entities/transaction-data';
import { FetchStatus } from '@providers/cache';
import { PublicKey } from '@solana/web3.js';
import { mockParsedTransactionDetails, mockTransactionStatus } from '@storybook-config/__fixtures__/transactions';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import type { SWRConfiguration } from 'swr';

import { FAST_RETRY, swrWrapper } from '@/app/__tests__/swr-hook';
import { invariant } from '@/app/shared/lib/invariant';
import { AutoRefresh } from '@/app/shared/lib/use-auto-refresh';

import {
    DEFAULT_SIGNATURE,
    FEE_PAYER,
    MOCK_FAILED_STATUS,
    MOCK_FAILED_TX,
    MOCK_PARSED_TX,
    MOCK_STATUS,
    RECIPIENT,
    TOKEN_ACCOUNT,
    TOKEN_MINT,
} from '../__fixtures__/transaction';
import { withTransactionProviders } from '../__fixtures__/withTransactionProviders';
import { SummaryCard } from '../SummaryCard';

vi.mock('next/navigation', () => import('@/app/__tests__/next-navigation'));

const mocks = vi.hoisted(() => ({ fetch: vi.fn(), gtag: vi.fn() }));

const UNNAMED_PROGRAM = gen.publicKey(1);
const CALLED_PROGRAM = gen.address(2);
const BASE_TX = MOCK_PARSED_TX.data?.transactionWithMeta as TransactionWithMeta;
const TRANSFER = BASE_TX.transaction.message.instructions[0];
const UNNAMED_INSTRUCTION = { accounts: [], data: '3Bxs4h24hBtQy9rw', programId: UNNAMED_PROGRAM };

beforeEach(() => {
    vi.stubGlobal('fetch', mocks.fetch);
    vi.stubGlobal('gtag', mocks.gtag);
    vi.stubEnv('NEXT_PUBLIC_GOOGLE_ANALYTICS_ID', 'G-TEST');
    mocks.fetch.mockResolvedValue({ json: async () => ({ idls: {} }), ok: true });
});

afterEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
});

describe('SummaryCard outcome row', () => {
    it('should state the failed instruction and its error in the Outcome row, and keep only the badge in Status', async () => {
        renderSummary({ parsed: MOCK_FAILED_TX, status: MOCK_FAILED_STATUS });

        expect(await findRow('Outcome')).toHaveTextContent(
            'Failed at #1, System Program: Transfer: generic instruction error',
        );
        expect((await findRow('Status')).textContent).toBe('StatusError');
    });

    it('should state the error from the status alone while the details fetch is open', async () => {
        renderSummary({ parsed: { status: FetchStatus.Fetching }, status: MOCK_FAILED_STATUS });

        expect(await findRow('Outcome')).toHaveTextContent('Failed at #1: generic instruction error');
    });

    it('should render no Outcome row for a successful transaction while the details fetch is open', async () => {
        renderSummary({ parsed: { status: FetchStatus.Fetching } });

        expect(await screen.findByText('Signature')).toBeInTheDocument();
        expect(screen.queryByText('Outcome')).not.toBeInTheDocument();
        expect(mocks.gtag).not.toHaveBeenCalled();
    });

    it('should state the SOL that the fee payer paid beyond the fee, and the instruction', async () => {
        renderSummary();

        expect(await findRow('Outcome')).toHaveTextContent('Paid ◎0.000005. System Program: Transfer');
    });

    it('should show a token amount with the link of its mint, and name a subject that is not the fee payer', async () => {
        renderSummary({
            parsed: transaction({
                accountKeys: [
                    { pubkey: FEE_PAYER, signer: true },
                    { pubkey: RECIPIENT, signer: true },
                    { pubkey: TOKEN_ACCOUNT, signer: false },
                ],
                postBalances: [999_995_000, 5, 5],
                preBalances: [1_000_000_000, 5, 5],
            }),
        });

        const row = await findRow('Outcome');
        expect(row).toHaveTextContent(`received 1 ${TOKEN_MINT.toBase58()}`);
        expect(linkTargets(row)).toContainEqual(expect.stringContaining(`/address/${RECIPIENT.toBase58()}`));
        expect(linkTargets(row)).toContainEqual(expect.stringContaining(`/address/${TOKEN_MINT.toBase58()}`));
    });

    it('should list three instructions and the count of the others', async () => {
        renderSummary({
            parsed: transaction({
                instructions: [TRANSFER, TRANSFER, TRANSFER, TRANSFER, TRANSFER],
                postBalances: [999_995_000, 0, 0, 1],
            }),
        });

        const row = await findRow('Outcome');
        expect(row).toHaveTextContent(
            'Called System Program: Transfer, System Program: Transfer, System Program: Transfer and 2 more',
        );
    });

    it('should link the program address of an instruction that no name source names', async () => {
        renderSummary({
            parsed: transaction({
                accountKeys: [...BASE_TX.transaction.message.accountKeys, { pubkey: UNNAMED_PROGRAM, signer: false }],
                instructions: [UNNAMED_INSTRUCTION],
                postBalances: [999_995_000, 0, 0, 1, 1],
                preBalances: [1_000_000_000, 0, 0, 1, 1],
            }),
        });

        const row = await findRow('Outcome');
        expect(row).toHaveTextContent('OutcomeCalled');
        expect(linkTargets(row)).toContainEqual(expect.stringContaining(`/address/${UNNAMED_PROGRAM.toBase58()}`));
        await waitFor(() =>
            expect(mocks.gtag).toHaveBeenCalledWith(
                'event',
                'tx_outcome_viewed',
                expect.objectContaining({ outcome_class: 'calls-unnamed' }),
            ),
        );
    });

    it('should show the markup of an AnchorError message as characters', async () => {
        const err = { InstructionError: [0, { Custom: 6040 }] };
        renderSummary({
            parsed: transaction({
                err,
                logMessages: [
                    `Program ${PublicKey.default.toBase58()} invoke [1]`,
                    'Program log: AnchorError occurred. Error Code: Slippage. Error Number: 6040. Error Message: <a href="https://example.com">claim</a>.',
                    `Program ${PublicKey.default.toBase58()} failed: custom program error: 0x1798`,
                ],
            }),
            status: mockTransactionStatus({ err }),
        });

        const row = await findRow('Outcome');
        expect(row).toHaveTextContent('Slippage. <a href="https://example.com">claim</a>.');
        expect(linkTargets(row)).not.toContain('https://example.com');
    });

    it('should link the account of an InsufficientFundsForRent error', async () => {
        const err = { InsufficientFundsForRent: { account_index: 1 } };
        renderSummary({ parsed: transaction({ err }), status: mockTransactionStatus({ err }) });

        const row = await findRow('Outcome');
        expect(row).toHaveTextContent('Failed: InsufficientFundsForRent');
        expect(linkTargets(row)).toContainEqual(expect.stringContaining(`/address/${RECIPIENT.toBase58()}`));
    });

    it('should link the unnamed program of the failed instruction and offer to edit its nickname in the colour of the sentence', async () => {
        const err = { InstructionError: [0, 'InvalidInstructionData'] };
        renderSummary({
            parsed: transaction({
                accountKeys: [...BASE_TX.transaction.message.accountKeys, { pubkey: UNNAMED_PROGRAM, signer: false }],
                err,
                instructions: [UNNAMED_INSTRUCTION],
            }),
            status: mockTransactionStatus({ err }),
        });

        const row = await findRow('Outcome');
        expect(linkTargets(row)).toContainEqual(expect.stringContaining(`/address/${UNNAMED_PROGRAM.toBase58()}`));
        expect(within(row).getByRole('button', { name: 'Edit nickname' })).toHaveClass('text-inherit');
    });

    describe('GA4 event', () => {
        it('should send one event with the class and the version, and none when the details load again', async () => {
            const { parsedEntries, rerender } = renderSummary({ parsed: MOCK_FAILED_TX, status: MOCK_FAILED_STATUS });

            await waitFor(() => expect(mocks.gtag).toHaveBeenCalledTimes(1));
            expect(mocks.gtag).toHaveBeenCalledWith('event', 'tx_outcome_viewed', {
                outcome_class: 'builtin-instruction-error',
                transaction_version: 'legacy',
            });

            parsedEntries[DEFAULT_SIGNATURE] = { status: FetchStatus.Fetching };
            rerender(<SummaryCard signature={DEFAULT_SIGNATURE} autoRefresh={AutoRefresh.Inactive} />);
            parsedEntries[DEFAULT_SIGNATURE] = MOCK_FAILED_TX;
            rerender(<SummaryCard signature={DEFAULT_SIGNATURE} autoRefresh={AutoRefresh.Inactive} />);

            expect(await findRow('Outcome')).toBeInTheDocument();
            expect(mocks.gtag).toHaveBeenCalledTimes(1);
        });

        it('should send the class unknown when the details hold no transaction', async () => {
            renderSummary({ parsed: mockParsedTransactionDetails() });

            await waitFor(() =>
                expect(mocks.gtag).toHaveBeenCalledWith('event', 'tx_outcome_viewed', {
                    outcome_class: 'unknown',
                    transaction_version: undefined,
                }),
            );
            expect(screen.queryByText('Outcome')).not.toBeInTheDocument();
        });

        it('should send no event for a signature that has no status', async () => {
            renderSummary({
                parsed: mockParsedTransactionDetails(),
                status: { data: { info: null, signature: DEFAULT_SIGNATURE }, status: FetchStatus.Fetched },
            });

            expect(await screen.findByText('Not Found')).toBeInTheDocument();
            expect(mocks.gtag).not.toHaveBeenCalled();
        });

        it('should wait for the IDL of a called program that failed, then send the class of the named error', async () => {
            const respondFor = deferIdlResponses();
            const err = { InstructionError: [0, { Custom: 6001 }] };
            renderSummary({
                parsed: transaction({
                    accountKeys: [
                        ...BASE_TX.transaction.message.accountKeys,
                        { pubkey: UNNAMED_PROGRAM, signer: false },
                    ],
                    err,
                    instructions: [UNNAMED_INSTRUCTION],
                    logMessages: [
                        `Program ${UNNAMED_PROGRAM.toBase58()} invoke [1]`,
                        `Program ${CALLED_PROGRAM} invoke [2]`,
                        `Program ${CALLED_PROGRAM} failed: custom program error: 0x1771`,
                        `Program ${UNNAMED_PROGRAM.toBase58()} failed: custom program error: 0x1771`,
                    ],
                }),
                status: mockTransactionStatus({ err }),
            });

            expect(await findRow('Outcome')).toHaveTextContent('custom error 6001');
            await respondFor(UNNAMED_PROGRAM.toBase58(), {});
            expect(mocks.gtag).not.toHaveBeenCalled();

            await respondFor(CALLED_PROGRAM, { anchor: { errors: [{ code: 6001, name: 'InvalidTick' }] } });

            await waitFor(() => expect(mocks.gtag).toHaveBeenCalledTimes(1));
            expect(mocks.gtag).toHaveBeenCalledWith(
                'event',
                'tx_outcome_viewed',
                expect.objectContaining({ outcome_class: 'program-error-named' }),
            );
            expect(await findRow('Outcome')).toHaveTextContent('InvalidTick');
        });

        it('should send the class of the custom code when the IDL fetch fails', async () => {
            mocks.fetch.mockResolvedValue({ ok: false, status: 502 });
            const err = { InstructionError: [0, { Custom: 6001 }] };
            renderSummary({
                parsed: transaction({
                    accountKeys: [
                        ...BASE_TX.transaction.message.accountKeys,
                        { pubkey: UNNAMED_PROGRAM, signer: false },
                    ],
                    err,
                    instructions: [UNNAMED_INSTRUCTION],
                    logMessages: [
                        `Program ${UNNAMED_PROGRAM.toBase58()} invoke [1]`,
                        `Program ${UNNAMED_PROGRAM.toBase58()} failed: custom program error: 0x1771`,
                    ],
                }),
                status: mockTransactionStatus({ err }),
            });

            await waitFor(() => expect(mocks.gtag).toHaveBeenCalledTimes(1));
            expect(mocks.gtag).toHaveBeenCalledWith(
                'event',
                'tx_outcome_viewed',
                expect.objectContaining({ outcome_class: 'program-error-code' }),
            );
        });

        it('should send no second event when a retry of a failed IDL fetch names the error', async () => {
            const err = { InstructionError: [0, { Custom: 6001 }] };
            mocks.fetch.mockResolvedValueOnce({ ok: false, status: 502 }).mockResolvedValue({
                json: async () => ({ idls: { anchor: { errors: [{ code: 6001, name: 'InvalidTick' }] } } }),
                ok: true,
            });
            renderSummary({
                parsed: transaction({
                    err,
                    logMessages: [
                        `Program ${CALLED_PROGRAM} invoke [1]`,
                        `Program ${CALLED_PROGRAM} failed: custom program error: 0x1771`,
                    ],
                }),
                status: mockTransactionStatus({ err }),
                swr: { ...FAST_RETRY, shouldRetryOnError: true },
            });

            expect(await screen.findByText('InvalidTick', { exact: false })).toBeInTheDocument();
            expect(mocks.gtag.mock.calls).toEqual([
                ['event', 'tx_outcome_viewed', expect.objectContaining({ outcome_class: 'program-error-code' })],
            ]);
        });

        it('should send the class of a failed transaction whose details fetch failed', async () => {
            renderSummary({ parsed: { status: FetchStatus.FetchFailed }, status: MOCK_FAILED_STATUS });

            await waitFor(() =>
                expect(mocks.gtag).toHaveBeenCalledWith(
                    'event',
                    'tx_outcome_viewed',
                    expect.objectContaining({ outcome_class: 'builtin-instruction-error' }),
                ),
            );
        });

        it('should wait for the IDL names of the instructions, then send the class of the named call', async () => {
            const respondFor = deferIdlResponses();
            renderSummary({
                parsed: transaction({
                    accountKeys: [
                        ...BASE_TX.transaction.message.accountKeys,
                        { pubkey: UNNAMED_PROGRAM, signer: false },
                    ],
                    instructions: [UNNAMED_INSTRUCTION],
                    postBalances: [999_995_000, 0, 0, 1, 1],
                    preBalances: [1_000_000_000, 0, 0, 1, 1],
                }),
            });

            expect(await findRow('Outcome')).toHaveTextContent('Called');
            expect(mocks.gtag).not.toHaveBeenCalled();

            await respondFor(UNNAMED_PROGRAM.toBase58(), { anchor: { metadata: { name: 'pump_amm' } } });

            await waitFor(() =>
                expect(mocks.gtag).toHaveBeenCalledWith(
                    'event',
                    'tx_outcome_viewed',
                    expect.objectContaining({ outcome_class: 'calls-named' }),
                ),
            );
            expect(mocks.gtag).toHaveBeenCalledTimes(1);
        });
    });
});

function renderSummary({
    parsed = MOCK_PARSED_TX,
    status = MOCK_STATUS,
    swr = {},
}: { parsed?: typeof MOCK_PARSED_TX; status?: typeof MOCK_STATUS; swr?: SWRConfiguration } = {}) {
    const parsedEntries = { [DEFAULT_SIGNATURE]: parsed };
    const Providers = withTransactionProviders(parsedEntries, { [DEFAULT_SIGNATURE]: status });
    const Swr = swrWrapper({ dedupingInterval: 0, shouldRetryOnError: false, ...swr });

    const view = render(<SummaryCard signature={DEFAULT_SIGNATURE} autoRefresh={AutoRefresh.Inactive} />, {
        wrapper: ({ children }) => (
            <Swr>
                <Providers>{children}</Providers>
            </Swr>
        ),
    });
    return { ...view, parsedEntries };
}

function deferIdlResponses(): (programAddress: string, idls: unknown) => Promise<void> {
    const respondByProgram = new Map<string, (response: unknown) => void>();
    mocks.fetch.mockImplementation((url: string) => {
        const programAddress = new URL(url, 'http://localhost').searchParams.get('programAddress') ?? '';
        return new Promise(resolve => respondByProgram.set(programAddress, resolve));
    });

    return async (programAddress, idls) => {
        await waitFor(() => expect(respondByProgram.has(programAddress)).toBe(true));
        await act(async () => respondByProgram.get(programAddress)?.({ json: async () => ({ idls }), ok: true }));
    };
}

async function findRow(label: string): Promise<HTMLElement> {
    // eslint-disable-next-line testing-library/no-node-access -- a key-value row has no role to query
    const row = (await screen.findByText(label)).parentElement;
    invariant(row, `the ${label} label has no row`);
    return row;
}

function linkTargets(row: HTMLElement): (string | null)[] {
    return within(row)
        .queryAllByRole('link')
        .map(link => link.getAttribute('href'));
}

function transaction({
    accountKeys = BASE_TX.transaction.message.accountKeys,
    instructions = BASE_TX.transaction.message.instructions,
    err = null,
    logMessages = [],
    preBalances = BASE_TX.meta?.preBalances,
    postBalances = BASE_TX.meta?.postBalances,
}: {
    accountKeys?: { pubkey: PublicKey; signer: boolean }[];
    instructions?: unknown[];
    err?: unknown;
    logMessages?: string[];
    preBalances?: number[];
    postBalances?: number[];
}) {
    return mockParsedTransactionDetails({
        transactionWithMeta: {
            ...BASE_TX,
            meta: { ...BASE_TX.meta, err, logMessages, postBalances, preBalances },
            transaction: {
                ...BASE_TX.transaction,
                message: { ...BASE_TX.transaction.message, accountKeys, instructions },
            },
        } as unknown as TransactionWithMeta,
    });
}
