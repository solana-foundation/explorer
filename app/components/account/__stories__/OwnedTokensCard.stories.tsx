import { gen } from '@__fixtures__/gen';
import {
    ownedToken,
    ownedTokensEntry,
    OWNER,
    USDC_HOLDING,
    USDC_MINT,
    USDC_TOKEN_INFO,
} from '@components/account/__fixtures__/owned-tokens';
import { getVerifiedTokenInfosSwrKey } from '@entities/token-info';
import {
    DispatchContext as TokensDispatch,
    type State as TokensState,
    StateContext as TokensStateCtx,
} from '@providers/accounts/tokens';
import { MockAccountsProvider } from '@storybook-config/__mocks__/MockAccountsProvider';
import { MockClusterProvider as ClusterProvider } from '@storybook-config/__mocks__/MockClusterProvider';
import type { Decorator, Meta, StoryObj } from '@storybook-config/types';
import React from 'react';
import { expect, within } from 'storybook/test';
import { SWRConfig, unstable_serialize } from 'swr';

import { OwnedTokensCard } from '../OwnedTokensCard';

const noop = () => undefined;

const WSOL_MINT = 'So11111111111111111111111111111111111111112';

const swrFallback = {
    [unstable_serialize(getVerifiedTokenInfosSwrKey([USDC_MINT, WSOL_MINT]))]: [USDC_TOKEN_INFO],
};

const tokensState = (entries: TokensState['entries']): TokensState => ({
    entries,
    url: 'https://api.mainnet-beta.solana.com',
});

const sampleTokensEntry = ownedTokensEntry([USDC_HOLDING]);

const sampleTokensWithLogosEntry = ownedTokensEntry([
    USDC_HOLDING,
    // No seeded logo for this mint exercises the fallback-logo branch alongside the seeded USDC row.
    ownedToken({ amount: 5000000000n, decimals: 9, uiAmountString: '5' }, gen.address(2), WSOL_MINT),
]);

function MockTokensState({ children, value }: { children: React.ReactNode; value: TokensState }) {
    return (
        <ClusterProvider>
            <MockAccountsProvider>
                <TokensStateCtx.Provider value={value}>
                    <TokensDispatch.Provider value={noop as any}>{children}</TokensDispatch.Provider>
                </TokensStateCtx.Provider>
            </MockAccountsProvider>
        </ClusterProvider>
    );
}

const withTokens: Decorator = Story => (
    <MockTokensState value={tokensState({ [OWNER]: sampleTokensEntry })}>
        <Story />
    </MockTokensState>
);

const withTokensAndLogos: Decorator = Story => (
    <MockTokensState value={tokensState({ [OWNER]: sampleTokensWithLogosEntry })}>
        <Story />
    </MockTokensState>
);

const withNoTokens: Decorator = Story => (
    <MockTokensState value={tokensState({ [OWNER]: ownedTokensEntry([]) })}>
        <Story />
    </MockTokensState>
);

const meta = {
    component: OwnedTokensCard,
    tags: ['autodocs', 'test'],
    title: 'Components/Account/OwnedTokensCard',
} satisfies Meta<typeof OwnedTokensCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const WithHoldings = {
    args: { address: OWNER },
    decorators: [withTokens],
} satisfies Story;

export const WithLogos: Story = {
    args: { address: OWNER },
    decorators: [
        Story => (
            <SWRConfig value={{ fallback: swrFallback, provider: () => new Map(), revalidateOnMount: false }}>
                <Story />
            </SWRConfig>
        ),
        withTokensAndLogos,
    ],
    play: async ({ canvasElement }) => {
        // GridTable mobile="stack" renders the balance in both the desktop and mobile layouts.
        const balances = await within(canvasElement).findAllByText('1,234.56 USDC');
        expect(balances.length).toBeGreaterThan(0);
        await expect(canvasElement.querySelector('img')).toHaveAttribute('src', USDC_TOKEN_INFO.logoURI);
    },
};

export const Empty: Story = {
    args: { address: OWNER },
    decorators: [withNoTokens],
};
