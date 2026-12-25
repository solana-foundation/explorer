import { useMintAccountInfo } from '@providers/accounts';
import { useScaledUiAmountMultiplier } from '@providers/accounts/tokens';
import { useCluster } from '@providers/cluster';
import { useTransactionDetails, useTransactionStatus } from '@providers/transactions';
import { PublicKey } from '@solana/web3.js';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Cluster } from '@utils/cluster';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { NATIVE_MINT_ADDRESS } from '@/app/shared/model/token-program';

import { useTransactionExplanation } from '../../model/use-transaction-explanation';
import { BaseExplainButton } from '../BaseExplainButton';
import { BaseTransactionExplanation } from '../BaseTransactionExplanation';

vi.mock('@providers/cluster', () => ({ useCluster: vi.fn() }));
vi.mock('@providers/accounts', async importOriginal => ({
    ...(await importOriginal<typeof import('@providers/accounts')>()),
    useMintAccountInfo: vi.fn(),
}));
vi.mock('@providers/accounts/tokens', async importOriginal => ({
    ...(await importOriginal<typeof import('@providers/accounts/tokens')>()),
    useScaledUiAmountMultiplier: vi.fn(),
}));
vi.mock('@entities/token-info', async importOriginal => ({
    ...(await importOriginal<typeof import('@entities/token-info')>()),
    useTokenInfo: () => ({ tokenInfo: undefined }),
}));
vi.mock('@providers/transactions', () => ({ useTransactionDetails: vi.fn(), useTransactionStatus: vi.fn() }));
vi.mock('@components/common/Address', () => ({
    Address: ({ pubkey, fetchTokenLabelInfo }: { pubkey: PublicKey; fetchTokenLabelInfo?: boolean }) => (
        <span>{fetchTokenLabelInfo ? `token label of ${pubkey.toBase58()}` : pubkey.toBase58()}</span>
    ),
}));

const SIGNATURE = '5DUyKAoiJK1teBs1d3UGX2W1q3TdoUndiV2s5SEoTmdDbKdQ3C3QDT2g4UKEubUpG7foypAmZoXPXKdooPrWnhoB';
const MARKUP = '<a href="https://example.com">x</a> [label](https://example.com)';
const mocks = { fetch: vi.fn(), gtag: vi.fn() };

function TransactionExplanation({ signature }: { signature: string }) {
    const explanation = useTransactionExplanation(signature);
    return (
        explanation && (
            <>
                <BaseExplainButton {...explanation} />
                <BaseTransactionExplanation {...explanation} />
            </>
        )
    );
}

function arrange({
    cluster = Cluster.Mainnet,
    confirmations = 'max' as number | 'max',
    found = true,
    version = 0 as number | 'legacy',
} = {}) {
    vi.mocked(useCluster).mockReturnValue({ cluster } as ReturnType<typeof useCluster>);
    vi.mocked(useTransactionStatus).mockReturnValue({ data: { info: found ? { confirmations } : null } } as ReturnType<
        typeof useTransactionStatus
    >);
    vi.mocked(useTransactionDetails).mockReturnValue({
        data: { transactionWithMeta: { transaction: { message: { instructions: [{}, {}] } }, version } },
    } as ReturnType<typeof useTransactionDetails>);
    return render(<TransactionExplanation signature={SIGNATURE} />);
}

function respondWith(body: unknown) {
    mocks.fetch.mockResolvedValue(Response.json(body));
}

describe('TransactionExplanation', () => {
    beforeEach(() => {
        vi.stubGlobal('fetch', mocks.fetch);
        vi.stubGlobal('gtag', mocks.gtag);
        vi.stubEnv('NEXT_PUBLIC_TRANSACTION_EXPLANATION_ENABLED', 'true');
        vi.stubEnv('NEXT_PUBLIC_TRANSACTION_EXPLANATION_MODEL', 'z-ai/glm-5.3-flash');
        vi.stubEnv('NEXT_PUBLIC_BOTID_ENABLED', 'true');
        vi.stubEnv('NEXT_PUBLIC_GOOGLE_ANALYTICS_ID', 'G-TEST');
        vi.mocked(useScaledUiAmountMultiplier).mockReturnValue({ multiplier: undefined, status: 'known' });
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.unstubAllEnvs();
        vi.clearAllMocks();
    });

    it('should send no request until the reader presses Explain, and hold the route in no link', () => {
        arrange();

        expect(screen.getByRole('button', { name: 'Explain' })).toBeEnabled();
        expect(mocks.fetch).not.toHaveBeenCalled();
        expect(screen.queryByRole('link')).toBeNull();
    });

    it('should show the explanation after a press, with markup as characters, and send the events', async () => {
        respondWith({
            explanation: {
                failure: null,
                headline: [{ text: MARKUP, type: 'text' }],
                kind: 'swap',
                note: null,
                steps: [{ instructions: [2], segments: [{ text: 'Sold the token', type: 'text' }] }],
            },
            status: 'ok',
        });
        arrange();

        await userEvent.click(screen.getByRole('button', { name: 'Explain' }));

        expect(await screen.findByText(MARKUP)).toBeInTheDocument();
        expect(screen.getAllByRole('link').map(link => link.getAttribute('href'))).toEqual(['#ix-2']);
        expect(mocks.gtag.mock.calls).toEqual([
            ['event', 'txexp_requested', { signature: SIGNATURE }],
            ['event', 'txexp_shown', { kind: 'swap', signature: SIGNATURE }],
        ]);
    });

    it('should fold and unfold the explanation with the same button, and keep the answer', async () => {
        respondWith({
            explanation: {
                failure: null,
                headline: [{ text: 'Sent SOL', type: 'text' }],
                kind: 'transfer',
                note: null,
                steps: [],
            },
            status: 'ok',
        });
        arrange();
        const button = screen.getByRole('button', { name: 'Explain' });
        const panel = screen.getByTestId('transaction-explanation-panel');
        expect(button).toHaveAttribute('aria-expanded', 'false');

        await userEvent.click(button);
        expect(await screen.findByText('Sent SOL')).toBeInTheDocument();
        expect(button).toHaveAttribute('aria-expanded', 'true');
        expect(panel).not.toHaveAttribute('inert');

        await userEvent.click(button);
        expect(button).toHaveAttribute('aria-expanded', 'false');
        expect(panel).toHaveAttribute('inert');

        await userEvent.click(button);
        expect(panel).not.toHaveAttribute('inert');
        expect(screen.getByText('Sent SOL')).toBeInTheDocument();
        expect(mocks.fetch).toHaveBeenCalledTimes(1);
    });

    it.each([
        ['swap', 'Swap'],
        ['other', undefined],
    ])('should title an explanation of the kind %s with %s', async (kind, title) => {
        respondWith({
            explanation: {
                failure: null,
                headline: [{ text: 'Called a program', type: 'text' }],
                kind,
                note: null,
                steps: [],
            },
            status: 'ok',
        });
        arrange();

        await userEvent.click(screen.getByRole('button', { name: 'Explain' }));

        expect(await screen.findByText('Called a program')).toBeInTheDocument();
        const text = screen.getByRole('region', { name: 'Explanation' }).textContent ?? '';
        expect(text.startsWith(`${title ?? ''}Called a program`)).toBe(true);
    });

    it('should show the failure and the note of an explanation', async () => {
        respondWith({
            explanation: {
                failure: [{ text: 'The price moved', type: 'text' }],
                headline: [{ text: 'Tried a swap', type: 'text' }],
                kind: 'swap',
                note: [{ text: 'Advanced a nonce', type: 'text' }],
                steps: [],
            },
            status: 'ok',
        });
        arrange();

        await userEvent.click(screen.getByRole('button', { name: 'Explain' }));

        expect(await screen.findByText('The price moved')).toBeInTheDocument();
        expect(screen.getByText('Advanced a nonce')).toBeInTheDocument();
    });

    it('should show the instruction count and no retry while the request is open', async () => {
        mocks.fetch.mockReturnValue(new Promise(() => undefined));
        arrange();

        await userEvent.click(screen.getByRole('button', { name: 'Explain' }));

        expect(screen.getByText('Reading 2 instructions…')).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull();
    });

    it('should show an amount of native SOL with its unit, in quotes', async () => {
        respondWith({
            explanation: {
                failure: null,
                headline: [
                    { text: 'Paid ', type: 'text' },
                    { amount: { amount: '0.5', asset: 'sol' }, type: 'amount' },
                ],
                kind: 'transfer',
                note: null,
                steps: [],
            },
            status: 'ok',
        });
        arrange();

        await userEvent.click(screen.getByRole('button', { name: 'Explain' }));

        expect(await screen.findByText((_, element) => element?.textContent === '“0.5 SOL”')).toBeInTheDocument();
    });

    it.each([
        // 1.5 has fewer digits than the mint has decimals, so it catches a scale at the digits of the text.
        [
            'scale a token amount by the multiplier of its mint',
            '1.5',
            { multiplier: '1.0098', status: 'known' },
            '1.5147',
        ],
        [
            'cut a scaled amount at the decimals of the mint',
            '1.47199898',
            { multiplier: '1.0098', status: 'known' },
            '1.48642457',
        ],
        ['show the amount as it is while the multiplier is not known', '1.5', { status: 'loading' }, '1.5'],
    ] as const)('should %s', async (_name, amount, multiplier, shown) => {
        vi.mocked(useScaledUiAmountMultiplier).mockReturnValue(multiplier);
        vi.mocked(useMintAccountInfo).mockReturnValue({ decimals: 8 } as ReturnType<typeof useMintAccountInfo>);
        respondWith({
            explanation: {
                failure: null,
                headline: [{ amount: { amount, asset: 'token', mint: NATIVE_MINT_ADDRESS }, type: 'amount' }],
                kind: 'transfer',
                note: null,
                steps: [],
            },
            status: 'ok',
        });
        arrange();

        await userEvent.click(screen.getByRole('button', { name: 'Explain' }));

        expect(await screen.findByText(shown, { selector: 'span' })).toBeInTheDocument();
    });

    it('should fetch the token label of every address on the card', async () => {
        respondWith({
            explanation: {
                failure: null,
                headline: [
                    { address: PublicKey.default.toBase58(), type: 'address' },
                    { text: ' sent ', type: 'text' },
                    { amount: { amount: '1', asset: 'token', mint: NATIVE_MINT_ADDRESS }, type: 'amount' },
                ],
                kind: 'transfer',
                note: null,
                steps: [],
            },
            status: 'ok',
        });
        arrange();

        await userEvent.click(screen.getByRole('button', { name: 'Explain' }));

        expect(await screen.findByText(`token label of ${PublicKey.default.toBase58()}`)).toBeInTheDocument();
        expect(screen.getByText(`token label of ${NATIVE_MINT_ADDRESS}`)).toBeInTheDocument();
    });

    it('should show the reason of a rejected answer and send it with the signature', async () => {
        respondWith({ status: 'rejected' });
        arrange();

        await userEvent.click(screen.getByRole('button', { name: 'Explain' }));

        expect(await screen.findByText('The Explorer could not explain this transaction.')).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull();
        expect(mocks.gtag).toHaveBeenLastCalledWith('event', 'txexp_failed', {
            reason: 'rejected',
            signature: SIGNATURE,
        });
    });

    it.each([
        ['an outdated page', 410, 'This page is out of date. Reload the page to explain this transaction.'],
        ['a refused browser', 401, 'The Explorer could not verify this browser, so it cannot explain the transaction.'],
    ])('should say what happened for %s, with no Retry', async (_case, status, text) => {
        mocks.fetch.mockResolvedValue(new Response('', { status }));
        arrange();

        await userEvent.click(screen.getByRole('button', { name: 'Explain' }));

        expect(await screen.findByText(text)).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull();
    });

    it.each([
        ['a failed function', () => new Response('', { status: 503 })],
        ['a pause', () => Response.json({ status: 'paused' })],
        ['a rate limit', () => new Response('', { status: 429 })],
    ])('should send a second request on Retry after %s', async (_case, respond) => {
        mocks.fetch.mockResolvedValueOnce(respond());
        arrange();
        await userEvent.click(screen.getByRole('button', { name: 'Explain' }));
        respondWith({ status: 'too-large' });

        await userEvent.click(await screen.findByRole('button', { name: 'Retry' }));

        expect(await screen.findByText('This transaction is too large to explain.')).toBeInTheDocument();
        expect(mocks.fetch).toHaveBeenCalledTimes(2);
    });

    it('should say that the feature is paused', async () => {
        respondWith({ status: 'paused' });
        arrange();

        await userEvent.click(screen.getByRole('button', { name: 'Explain' }));

        expect(await screen.findByText('Explanations are paused. Try again later.')).toBeInTheDocument();
    });

    it('should offer Explain for a version 1 transaction', () => {
        arrange({ version: 1 });

        expect(screen.getByRole('button', { name: 'Explain' })).toBeEnabled();
    });

    it('should disable the button for a transaction that is not finalized', () => {
        arrange({ confirmations: 12 });

        expect(screen.getByRole('button', { name: 'Explain' })).toBeDisabled();
    });

    it.each([
        ['a devnet cluster', () => arrange({ cluster: Cluster.Devnet })],
        [
            'the feature turned off',
            () => (vi.stubEnv('NEXT_PUBLIC_TRANSACTION_EXPLANATION_ENABLED', 'false'), arrange()),
        ],
        ['a signature that the cluster does not have', () => arrange({ found: false })],
    ])('should render nothing for %s', (_name, renderCard) => {
        expect(renderCard().container).toBeEmptyDOMElement();
    });
});
