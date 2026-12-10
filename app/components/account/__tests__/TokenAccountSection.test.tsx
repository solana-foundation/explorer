import { type TokenInfo, useTokenInfo } from '@entities/token-info';
import { redactedTokenInfo, tokenInfo } from '@entities/token-info/__fixtures__/token-info';
import type { Account } from '@providers/accounts';
import { TOKEN_2022_PROGRAM_ID, TOKEN_PROGRAM_ID } from '@providers/accounts/tokens';
import { PublicKey } from '@solana/web3.js';
import { render, screen } from '@testing-library/react';
import { Cluster } from '@utils/cluster';
import type { TokenAccount } from '@validators/accounts/token';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { NATIVE_MINT_ADDRESS } from '@/app/shared/model/token-program';

import { TokenAccountSection } from '../TokenAccountSection';

vi.mock('next/navigation', () => import('@/app/__tests__/next-navigation'));
vi.mock('@providers/cluster', () => ({ useCluster: () => ({ cluster: Cluster.Mainnet }) }));
vi.mock('@entities/account', () => ({ useRefreshAccount: () => vi.fn() }));
vi.mock('@features/account', () => ({
    AccountCard: ({ children, title }: { children: ReactNode; title: string }) => (
        <section>
            <h2>{title}</h2>
            {children}
        </section>
    ),
}));
vi.mock('@components/common/Address', () => ({ Address: () => null }));
vi.mock('@entities/token-info', async importOriginal => ({
    ...(await importOriginal<typeof import('@entities/token-info')>()),
    useTokenInfo: vi.fn(),
}));
vi.mock('@providers/accounts/tokens', async importOriginal => ({
    ...(await importOriginal<typeof import('@providers/accounts/tokens')>()),
    useScaledUiAmountMultiplier: () => ({ multiplier: undefined, status: 'known' }),
}));

const WEBSITE = 'https://www.circle.com/en/usdc';

const ADDRESS = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';

const MINT: TokenAccount = {
    info: { decimals: 6, freezeAuthority: null, isInitialized: true, mintAuthority: null, supply: '1' },
    type: 'mint',
};

const TOKEN_ACCOUNT_INFO = {
    mint: ADDRESS,
    owner: ADDRESS,
    state: 'initialized',
    tokenAmount: { amount: '1000000', decimals: 6, uiAmountString: '1' },
};

const ACCOUNT: Account = {
    data: { parsed: { parsed: MINT, program: 'spl-token' } },
    executable: false,
    lamports: 1,
    owner: new PublicKey('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA'),
    pubkey: new PublicKey(ADDRESS),
    space: 82,
};

describe('TokenAccountSection', () => {
    it.each([
        ['Overview', 'has a name', tokenInfo(ADDRESS)],
        ['Token Mint', 'has no name', redactedTokenInfo(ADDRESS)],
    ])('should title the mint card %s when the token info %s', (title, _, info) => {
        renderMint(info);

        expect(screen.getByRole('heading', { name: title })).toBeInTheDocument();
    });

    it('should link the website of the token info', () => {
        renderMint({ ...tokenInfo(ADDRESS, true), website: WEBSITE });

        expect(screen.getByRole('link', { name: WEBSITE })).toHaveAttribute('href', WEBSITE);
    });

    it.each([
        { isNative: false, label: 'Token balance (USDC)' },
        { isNative: true, label: 'Token balance (SOL)' },
    ])('should label the balance of a token account with isNative $isNative as $label', ({ isNative, label }) => {
        vi.mocked(useTokenInfo).mockReturnValue({
            isLoading: false,
            kind: 'listed',
            tokenInfo: { ...tokenInfo(ADDRESS), symbol: 'USDC' },
        });

        render(
            <TokenAccountSection
                account={ACCOUNT}
                tokenAccount={{ info: { ...TOKEN_ACCOUNT_INFO, isNative }, type: 'account' }}
            />,
        );

        expect(screen.getByText(label)).toBeInTheDocument();
    });
});

describe('TokenAccountSection supply', () => {
    it('should keep every digit of a supply above 2^53', () => {
        renderMintInfo({ decimals: 6, supply: '9007199254740993' });

        expect(screen.getByText('9,007,199,254.740993')).toBeInTheDocument();
    });

    it('should scale the supply by the multiplier and keep the decimals of the mint', () => {
        const multiplier = '1.007474126658766';
        renderMintInfo({
            decimals: 8,
            extensions: [
                {
                    extension: 'scaledUiAmountConfig',
                    state: {
                        authority: null,
                        multiplier,
                        newMultiplier: multiplier,
                        newMultiplierEffectiveTimestamp: 0,
                    },
                },
            ],
            supply: '23532095161',
        });

        expect(screen.getByText('237.0797702')).toBeInTheDocument();
    });
});

describe('TokenAccountSection wrapped SOL account', () => {
    const info = {
        isNative: true,
        mint: NATIVE_MINT_ADDRESS,
        owner: ADDRESS,
        rentExemptReserve: { amount: '2039280', decimals: 9, uiAmountString: '0.00203928' },
        state: 'initialized',
        tokenAmount: { amount: '1234500000000', decimals: 9, uiAmountString: '1234.5' },
    };

    beforeEach(() => {
        vi.mocked(useTokenInfo).mockReturnValue({ isLoading: false, kind: 'listed', tokenInfo: tokenInfo(ADDRESS) });
    });

    it('should show the balance in SOL', () => {
        render(<TokenAccountSection account={toAccount(TOKEN_PROGRAM_ID)} tokenAccount={{ info, type: 'account' }} />);

        expect(screen.getByText('◎1,234.5')).toBeInTheDocument();
    });

    it('should show the rent-exempt reserve, not the balance, in its row', () => {
        render(<TokenAccountSection account={toAccount(TOKEN_PROGRAM_ID)} tokenAccount={{ info, type: 'account' }} />);

        expect(screen.getByText('◎0.00203928')).toBeInTheDocument();
    });

    it('should show the delegated amount in SOL', () => {
        const delegated = {
            ...info,
            delegate: ADDRESS,
            delegatedAmount: { amount: '500000000', decimals: 9, uiAmountString: '0.5' },
        };

        render(
            <TokenAccountSection
                account={toAccount(TOKEN_PROGRAM_ID)}
                tokenAccount={{ info: delegated, type: 'account' }}
            />,
        );

        expect(screen.getByText('◎0.5')).toBeInTheDocument();
    });
});

function renderMint(info: TokenInfo): void {
    render(<TokenAccountSection account={ACCOUNT} tokenAccount={MINT} tokenInfo={info} />);
}

function renderMintInfo({
    decimals,
    extensions,
    supply,
}: {
    decimals: number;
    extensions?: unknown[];
    supply: string;
}): void {
    const info = { decimals, extensions, freezeAuthority: null, isInitialized: true, mintAuthority: null, supply };

    render(<TokenAccountSection account={toAccount(TOKEN_2022_PROGRAM_ID)} tokenAccount={{ info, type: 'mint' }} />);
}

function toAccount(owner: PublicKey): Account {
    return { data: {}, executable: false, lamports: 1, owner, pubkey: new PublicKey(ADDRESS) };
}
