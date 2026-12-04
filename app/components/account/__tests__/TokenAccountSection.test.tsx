import { type Account } from '@providers/accounts';
import { TOKEN_2022_PROGRAM_ID, TOKEN_PROGRAM_ID } from '@providers/accounts/tokens';
import { PublicKey } from '@solana/web3.js';
import { render, screen } from '@testing-library/react';
import { Cluster } from '@utils/cluster';
import { type ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { NATIVE_MINT_ADDRESS } from '@/app/shared/model/token-program';

import { TokenAccountSection } from '../TokenAccountSection';

vi.mock('next/navigation', () => import('@/app/__tests__/next-navigation'));
vi.mock('@providers/cluster', () => ({ useCluster: () => ({ cluster: Cluster.Mainnet }) }));
vi.mock('@providers/accounts/tokens', async importOriginal => ({
    ...(await importOriginal<typeof import('@providers/accounts/tokens')>()),
    useScaledUiAmountMultiplier: () => ({ multiplier: undefined, status: 'known' }),
}));
vi.mock('@entities/account', async importOriginal => ({
    ...(await importOriginal<typeof import('@entities/account')>()),
    useRefreshAccount: () => vi.fn(),
}));
vi.mock('@entities/token-info', async importOriginal => ({
    ...(await importOriginal<typeof import('@entities/token-info')>()),
    fetchTokenInfoFromApi: () => Promise.resolve(undefined),
}));
vi.mock('@features/account', () => ({ AccountCard: ({ children }: { children: ReactNode }) => <div>{children}</div> }));
vi.mock('@components/common/Address', () => ({ Address: () => <span>address</span> }));

const ADDRESS = new PublicKey('XsoCS1TfEyfFhfvj8EtZ528L3CaKBDBRqRapnBbDF2W');

describe('TokenAccountSection supply', () => {
    it('should keep every digit of a supply above 2^53', () => {
        renderMint({ decimals: 6, supply: '9007199254740993' });

        expect(screen.getByText('9,007,199,254.740993')).toBeInTheDocument();
    });

    it('should scale the supply by the multiplier and keep the decimals of the mint', () => {
        const multiplier = '1.007474126658766';
        renderMint({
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
        owner: ADDRESS.toBase58(),
        rentExemptReserve: { amount: '2039280', decimals: 9, uiAmountString: '0.00203928' },
        state: 'initialized',
        tokenAmount: { amount: '1234500000000', decimals: 9, uiAmountString: '1234.5' },
    };

    it('should show the balance in SOL', () => {
        render(<TokenAccountSection account={toAccount(TOKEN_PROGRAM_ID)} tokenAccount={{ info, type: 'account' }} />);

        expect(screen.getByText('◎1,234.5')).toBeInTheDocument();
    });

    it('should show the rent-exempt reserve, not the balance, in its row', () => {
        render(<TokenAccountSection account={toAccount(TOKEN_PROGRAM_ID)} tokenAccount={{ info, type: 'account' }} />);

        expect(screen.getByText('◎0.00203928')).toBeInTheDocument();
    });
});

function renderMint({ decimals, extensions, supply }: { decimals: number; extensions?: unknown[]; supply: string }) {
    const info = { decimals, extensions, freezeAuthority: null, isInitialized: true, mintAuthority: null, supply };

    return render(
        <TokenAccountSection account={toAccount(TOKEN_2022_PROGRAM_ID)} tokenAccount={{ info, type: 'mint' }} />,
    );
}

function toAccount(owner: PublicKey): Account {
    return { data: {}, executable: false, lamports: 1, owner, pubkey: ADDRESS };
}
