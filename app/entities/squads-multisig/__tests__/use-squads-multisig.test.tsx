import { gen } from '@__fixtures__/gen';
import type { Program } from '@coral-xyz/anchor';
import { SQUADS_V3_ADDRESS, SQUADS_V4_ADDRESS } from '@explorer/decoder-squads/program-ids';
import type { SquadsVersion } from '@explorer/decoder-squads/vault-check';
import { type Address, address } from '@solana/kit';
import { PublicKey } from '@solana/web3.js';
import { renderHook } from '@testing-library/react';
import { Cluster } from '@utils/cluster';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { swrWrapper, waitForHook } from '@/app/__tests__/swr-hook';
import { Logger } from '@/app/shared/lib/logger';

import { useSquadsMultisig } from '../model/use-squads-multisig';

const MULTISIG = address(gen.address(1));
const V4_ACCOUNT = { members: [{ key: gen.publicKey(2) }, { key: gen.publicKey(3) }], threshold: 2 };
const V3_ACCOUNT = { keys: [gen.publicKey(2), gen.publicKey(3)], threshold: 1 };
const ACCOUNT_DATA = new Uint8Array([1, 2, 3]);

describe('useSquadsMultisig', () => {
    afterEach(() => {
        vi.clearAllMocks();
    });

    it.each([
        ['v4', 'multisig', V4_ACCOUNT, SQUADS_V4_ADDRESS],
        ['v3', 'ms', V3_ACCOUNT, SQUADS_V3_ADDRESS],
    ] as const)(
        'should decode a %s multisig through the %s account client',
        async (version, accountClientName, account, owner) => {
            const accountClient = squadsAccountClient(account, owner);

            const { result } = renderMultisigHook(
                programWithAccountClients({ [accountClientName]: accountClient }),
                version,
            );

            await waitForHook(() => expect(result.current.data).toEqual({ multisig: account, version }));
            expect(accountClient.getAccountInfo).toHaveBeenCalledWith(MULTISIG, 'confirmed');
            expect(accountClient.coder.accounts.decode).toHaveBeenCalledWith(accountClientName, ACCOUNT_DATA);
        },
    );

    it('should report an error and decode nothing when another program owns the multisig account', async () => {
        const accountClient = squadsAccountClient(V4_ACCOUNT, SQUADS_V3_ADDRESS);

        const { result } = renderMultisigHook(programWithAccountClients({ multisig: accountClient }), 'v4');

        await waitForHook(() =>
            expect(result.current.error).toEqual(
                new Error('Squads v4 multisig account is not owned by the Squads v4 program'),
            ),
        );
        expect(accountClient.coder.accounts.decode).not.toHaveBeenCalled();
        expect(result.current.data).toBeUndefined();
    });

    it('should report an error when the multisig account does not exist', async () => {
        const accountClient = { ...squadsAccountClient(V4_ACCOUNT), getAccountInfo: vi.fn().mockResolvedValue(null) };

        const { result } = renderMultisigHook(programWithAccountClients({ multisig: accountClient }), 'v4');

        await waitForHook(() =>
            expect(result.current.error).toEqual(new Error('Squads v4 multisig account does not exist')),
        );
    });

    it('should return null and report to Sentry when a v4 multisig holds a v3 account', async () => {
        const { result } = renderMultisigHook(
            programWithAccountClients({ multisig: squadsAccountClient(V3_ACCOUNT) }),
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
        const { result, rerender } = renderMultisigHook(null, 'v4');

        rerender({ anchorProgram: programWithAccountClients({ multisig: squadsAccountClient(V4_ACCOUNT) }) });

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
        const accountClient = squadsAccountClient(V4_ACCOUNT);

        const { result } = renderMultisigHook(
            programWithAccountClients({ multisig: accountClient }),
            'v4',
            Cluster.Devnet,
        );

        await waitForHook(() => expect(result.current.data).toBeNull());
        expect(accountClient.getAccountInfo).not.toHaveBeenCalled();
    });
});

function renderMultisigHook(anchorProgram: Program | null, version: SquadsVersion, cluster = Cluster.Mainnet) {
    return renderHook(
        props =>
            useSquadsMultisig({ anchorProgram: props.anchorProgram, cluster, vault: { multisig: MULTISIG, version } }),
        {
            initialProps: { anchorProgram },
            wrapper: swrWrapper({ shouldRetryOnError: false }),
        },
    );
}

function squadsAccountClient(decodedAccount: unknown, owner: Address = SQUADS_V4_ADDRESS) {
    return {
        coder: { accounts: { decode: vi.fn().mockReturnValue(decodedAccount) } },
        getAccountInfo: vi.fn().mockResolvedValue({ data: ACCOUNT_DATA, owner: new PublicKey(owner) }),
    };
}

function programWithAccountClients(accountClients: Record<string, ReturnType<typeof squadsAccountClient>>): Program {
    return { account: accountClients } as unknown as Program;
}
