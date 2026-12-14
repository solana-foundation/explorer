import { makeAccount } from '@entities/account/__fixtures__/account';
import { type Account, DispatchContext, FetchersContext, type State, StateContext } from '@providers/accounts';
import { TOKEN_PROGRAM_ID } from '@providers/accounts/tokens';
import { PublicKey, SystemProgram } from '@solana/web3.js';
import React from 'react';

import { FetchStatus } from '@/app/providers/cache';
import { invariant } from '@/app/shared/lib/invariant';
import { MAINNET_BETA_URL } from '@/app/utils/cluster';
import { LOADER_IDS } from '@/app/utils/programs';

// BPF Loader 2 program ID - using key from LOADER_IDS
const BPF_LOADER_2_KEY = Object.keys(LOADER_IDS).find(key => LOADER_IDS[key] === 'BPF Loader 2');
invariant(BPF_LOADER_2_KEY, 'BPF Loader 2 program ID not found in LOADER_IDS');
const BPF_LOADER_2 = new PublicKey(BPF_LOADER_2_KEY);

// Mock account data for programs
const createMockProgramAccount = (pubkey: PublicKey): Account =>
    makeAccount({
        executable: true,
        lamports: 5_542_247_638, // ~5.54 SOL
        owner: BPF_LOADER_2,
        pubkey,
        space: 36,
    });

// Pre-populated mock entries for known programs
const mockState: State = {
    url: MAINNET_BETA_URL,
    entries: {
        [SystemProgram.programId.toBase58()]: {
            data: createMockProgramAccount(SystemProgram.programId),
            status: FetchStatus.Fetched,
        },
        [TOKEN_PROGRAM_ID.toBase58()]: {
            data: createMockProgramAccount(TOKEN_PROGRAM_ID),
            status: FetchStatus.Fetched,
        },
    },
};

// Mock fetchers that do nothing
const mockFetchers = {
    parsed: { fetch: () => {} },
    raw: { fetch: () => {} },
    skip: { fetch: () => {} },
};

type MockAccountsProviderProps = {
    children: React.ReactNode;
    /**
     * Extra cache entries, merged over the built-in program accounts. Lets a story drive a component that reads
     * an account by address without touching this shared fixture - see `withMockTransactions`.
     */
    accounts?: State['entries'];
    state?: State;
};

/**
 * Mock provider for Storybook stories that replaces AccountsProvider.
 *
 * Provides pre-populated account data for commonly used programs
 * (System Program, Token Program, etc.) without making network requests.
 *
 * @example
 * ```tsx
 * import { MockAccountsProvider } from '../../../../../.storybook/__mocks__/MockAccountsProvider';
 *
 * const meta = {
 *     decorators: [
 *         Story => (
 *             <ClusterProvider>
 *                 <MockAccountsProvider>
 *                     <Story />
 *                 </MockAccountsProvider>
 *             </ClusterProvider>
 *         ),
 *     ],
 * };
 * ```
 *
 * To add more mock accounts, add entries to the `mockState.entries` object.
 */
export function MockAccountsProvider({ accounts, children, state: base = mockState }: MockAccountsProviderProps) {
    const state: State = React.useMemo(
        () => (accounts ? { ...base, entries: { ...base.entries, ...accounts } } : base),
        [accounts, base],
    );

    return (
        <StateContext.Provider value={state}>
            <DispatchContext.Provider value={() => {}}>
                <FetchersContext.Provider value={mockFetchers as any}>{children}</FetchersContext.Provider>
            </DispatchContext.Provider>
        </StateContext.Provider>
    );
}
