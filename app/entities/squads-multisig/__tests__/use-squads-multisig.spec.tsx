import { gen } from '@__fixtures__/gen';
import type { Program } from '@coral-xyz/anchor';
import type { SquadsVersion } from '@explorer/decoder-squads/vault-check';
import { address } from '@solana/kit';
import { renderHook } from '@testing-library/react';
import { Cluster } from '@utils/cluster';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { swrWrapper, waitForHook } from '@/app/__tests__/swr-hook';
import { Logger } from '@/app/shared/lib/logger';

import { useSquadsMultisig } from '../model/use-squads-multisig';

const MULTISIG = address(gen.address(1));
const V4_ACCOUNT = { members: [{ key: gen.publicKey(2) }, { key: gen.publicKey(3) }], threshold: 2 };
const V3_ACCOUNT = { keys: [gen.publicKey(2), gen.publicKey(3)], threshold: 1 };

describe('useSquadsMultisig', () => {
    afterEach(() => {
        vi.clearAllMocks();
    });

    it.each([
        ['v4', 'multisig', V4_ACCOUNT],
        ['v3', 'ms', V3_ACCOUNT],
    ] as const)(
        'should fetch a %s multisig through the %s account client',
        async (version, accountClientName, account) => {
            const fetchAccount = vi.fn().mockResolvedValue(account);

            const { result } = renderMultisigHook(
                programWithAccountClients({ [accountClientName]: fetchAccount }),
                version,
            );

            await waitForHook(() => expect(result.current.data).toEqual({ multisig: account, version }));
            expect(fetchAccount).toHaveBeenCalledWith(MULTISIG, 'confirmed');
        },
    );

    it('should return null and report to Sentry when a v4 multisig holds a v3 account', async () => {
        const { result } = renderMultisigHook(
            programWithAccountClients({ multisig: vi.fn().mockResolvedValue(V3_ACCOUNT) }),
            'v4',
        );

        await waitForHook(() => expect(result.current.data).toBeNull());
        expect(Logger.error).toHaveBeenCalledWith(
            new Error('[squads-multisig] Multisig account does not match its Squads schema'),
            {
                sentry: 'always',
                sentryExtras: {
                    multisig: MULTISIG,
                    validationError: expect.stringContaining('members'),
                    version: 'v4',
                },
            },
        );
    });

    it('should fetch the multisig once the Anchor program loads', async () => {
        const fetchAccount = vi.fn().mockResolvedValue(V4_ACCOUNT);
        const { result, rerender } = renderMultisigHook(null, 'v4');

        rerender({ anchorProgram: programWithAccountClients({ multisig: fetchAccount }) });

        await waitForHook(() => expect(result.current.data).toEqual({ multisig: V4_ACCOUNT, version: 'v4' }));
    });

    it('should report an error and no data when the Anchor program has no v4 account client', async () => {
        const { result } = renderMultisigHook(programWithAccountClients({}), 'v4');

        await waitForHook(() =>
            expect(result.current.error).toEqual(new Error('Squads v4 account client is not loaded')),
        );
        expect(result.current.data).toBeUndefined();
    });

    it('should return null without a request on another cluster', async () => {
        const fetchAccount = vi.fn().mockResolvedValue(V4_ACCOUNT);

        const { result } = renderMultisigHook(
            programWithAccountClients({ multisig: fetchAccount }),
            'v4',
            Cluster.Devnet,
        );

        await waitForHook(() => expect(result.current.data).toBeNull());
        expect(fetchAccount).not.toHaveBeenCalled();
    });
});

function renderMultisigHook(anchorProgram: Program | null, version: SquadsVersion, cluster = Cluster.Mainnet) {
    return renderHook(props => useSquadsMultisig(props.anchorProgram, { multisig: MULTISIG, version }, cluster), {
        initialProps: { anchorProgram },
        wrapper: swrWrapper({ shouldRetryOnError: false }),
    });
}

function programWithAccountClients(fetchByAccountClient: Record<string, () => Promise<unknown>>): Program {
    const account = Object.fromEntries(
        Object.entries(fetchByAccountClient).map(([accountClientName, fetch]) => [accountClientName, { fetch }]),
    );
    return { account } as unknown as Program;
}
