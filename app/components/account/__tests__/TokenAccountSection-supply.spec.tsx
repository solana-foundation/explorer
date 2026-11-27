import { type Account } from '@providers/accounts';
import { PublicKey } from '@solana/web3.js';
import { render, screen } from '@testing-library/react';
import { Cluster } from '@utils/cluster';
import { type ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { TokenAccountSection } from '../TokenAccountSection';

vi.mock('@providers/cluster', () => ({ useCluster: () => ({ cluster: Cluster.Mainnet }) }));
vi.mock('@entities/account', async importOriginal => ({
    ...(await importOriginal<typeof import('@entities/account')>()),
    useRefreshAccount: () => vi.fn(),
}));
vi.mock('@features/account', () => ({ AccountCard: ({ children }: { children: ReactNode }) => <div>{children}</div> }));
vi.mock('@components/common/Address', () => ({ Address: () => <span>address</span> }));
vi.mock('@components/account/token-extensions/ScaledUiAmountMultiplierTooltip', () => ({
    default: ({ rawAmount }: { rawAmount?: string }) => (
        <span data-raw-amount={rawAmount} data-testid="scaled-tooltip" />
    ),
}));

const MINT = new PublicKey('XsoCS1TfEyfFhfvj8EtZ528L3CaKBDBRqRapnBbDF2W');

describe('TokenAccountSection supply', () => {
    it('should keep every digit of a supply above 2^53 in the multiplier tooltip', () => {
        renderMint({ decimals: 6, supply: '9007199254740993' });

        expect(screen.getByTestId('scaled-tooltip')).toHaveAttribute('data-raw-amount', '9,007,199,254.740993');
    });
});

function renderMint({ decimals, supply }: { decimals: number; supply: string }) {
    const account: Account = {
        data: {},
        executable: false,
        lamports: 1,
        owner: new PublicKey('TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'),
        pubkey: MINT,
    };
    const info = { decimals, freezeAuthority: null, isInitialized: true, mintAuthority: null, supply };

    return render(<TokenAccountSection account={account} tokenAccount={{ info, type: 'mint' }} />);
}
