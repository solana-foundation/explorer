import { getSquadsMultisigUrl } from '@explorer/decoder-squads/multisig-endpoint';
import { address } from '@solana/kit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { InspectorLogger } from '../../logger.js';
import {
    notFoundAccountProbe,
    parsedAccountProbe,
    rawAccountProbe,
} from '../../accounts/__tests__/account-fixtures.js';
import { squadsV3Idl } from '../idls/squads-v3.js';
import { squadsV4Idl } from '../idls/squads-v4.js';
import type { AccountProbeEnvelope } from '../../rpc/types.js';
import { resolveSquadsMultisigReference } from '../squads-multisig.js';

const { tryCreateIdlClientMock } = vi.hoisted(() => ({
    tryCreateIdlClientMock: vi.fn(),
}));

vi.mock('@explorer/idl-decode', () => ({
    tryCreateIdlClient: tryCreateIdlClientMock,
}));

const AUTHORITY = 'AeLnXCBPaQHGWRLr2saFsEVfnMNuKixRAbWCT9P5twgZ';
const MULTISIG_ADDRESS = 'Msig111111111111111111111111111111111111111';
const SQUADS_V3_PROGRAM = 'SMPLecH534NA9acpos4G6x7uf3LWbCAwZQE9e8ZekMu';
const SQUADS_V4_PROGRAM = 'SQDS4ep65T869zMMBKyuUq6aD6EgTu8psMjkvj52pCf';
const MAINNET = 'mainnet-beta' as const;
const MULTISIG_BYTES = new Uint8Array([1, 2, 3, 4]);
const VAULT_NOT_FOUND_RESPONSE = { message: 'Bad request: Vault not found', status: 400 };

function createLoggerMock(): InspectorLogger {
    return { debug: vi.fn(), error: vi.fn(), info: vi.fn(), warn: vi.fn() };
}

function createDependencies(
    envelope: AccountProbeEnvelope = rawAccountProbe({ bytes: MULTISIG_BYTES, owner: SQUADS_V4_PROGRAM }),
) {
    return { fetchAccountInfo: vi.fn().mockResolvedValue(envelope), logger: createLoggerMock() };
}

function stubVaultCheckPayload(payload: unknown, status = 200): ReturnType<typeof vi.fn> {
    const fetchMock = vi.fn().mockResolvedValue(Response.json(payload, { status }));
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
}

function stubSquadsVault(version: string): ReturnType<typeof vi.fn> {
    return stubVaultCheckPayload({ address: MULTISIG_ADDRESS, metadata: { version } });
}

function stubDecodedAccount(decoded: Record<string, unknown>): ReturnType<typeof vi.fn> {
    const decodeAccountData = vi.fn().mockReturnValue([undefined, decoded]);
    tryCreateIdlClientMock.mockReturnValue([undefined, { decodeAccountData }]);
    return decodeAccountData;
}

describe('resolveSquadsMultisigReference', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    describe('guard clauses', () => {
        it('should return not_multisig for a null authority', async () => {
            await expect(resolveSquadsMultisigReference(null, MAINNET, createDependencies())).resolves.toEqual({
                status: 'not_multisig',
            });
        });

        it('should return unknown for a non-mainnet cluster', async () => {
            await expect(resolveSquadsMultisigReference(AUTHORITY, 'devnet', createDependencies())).resolves.toEqual({
                reason: 'source_unavailable',
                status: 'unknown',
            });
        });

        it('should return unknown and warn without a request when the authority is not an address', async () => {
            const fetchMock = stubVaultCheckPayload(VAULT_NOT_FOUND_RESPONSE, 400);
            const dependencies = createDependencies();

            await expect(resolveSquadsMultisigReference('not-an-address', MAINNET, dependencies)).resolves.toEqual({
                reason: 'source_unavailable',
                status: 'unknown',
            });
            expect(fetchMock).not.toHaveBeenCalled();
            expect(dependencies.logger.warn).toHaveBeenCalledWith(
                expect.stringContaining('squads vault check failed'),
                expect.objectContaining({
                    error: expect.objectContaining({ message: 'Upgrade authority is not an address' }),
                }),
            );
        });
    });

    describe('squads vault check', () => {
        it('should return unknown and warn when the vault check request rejects', async () => {
            vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network error')));
            const dependencies = createDependencies();

            await expect(resolveSquadsMultisigReference(AUTHORITY, MAINNET, dependencies)).resolves.toEqual({
                reason: 'source_unavailable',
                status: 'unknown',
            });
            expect(dependencies.logger.warn).toHaveBeenCalledWith(
                expect.stringContaining('squads vault check failed'),
                expect.objectContaining({
                    error: expect.objectContaining({
                        message: 'Squads vault check failed: unreachable: network error',
                        name: 'Error',
                    }),
                    upgradeAuthority: AUTHORITY,
                }),
            );
        });

        it('should return unknown when the vault check responds with an HTTP error', async () => {
            vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('Internal Server Error', { status: 500 })));
            const dependencies = createDependencies();

            await expect(resolveSquadsMultisigReference(AUTHORITY, MAINNET, dependencies)).resolves.toEqual({
                reason: 'source_unavailable',
                status: 'unknown',
            });
            expect(dependencies.logger.warn).toHaveBeenCalledWith(
                expect.stringContaining('squads vault check failed'),
                expect.objectContaining({
                    error: expect.objectContaining({ message: 'Squads vault check failed: upstream-status 500' }),
                }),
            );
        });

        it('should return unknown and warn when the vault check body is not JSON', async () => {
            vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('<html>Bad Gateway</html>')));
            const dependencies = createDependencies();

            await expect(resolveSquadsMultisigReference(AUTHORITY, MAINNET, dependencies)).resolves.toEqual({
                reason: 'source_unavailable',
                status: 'unknown',
            });
            expect(dependencies.logger.warn).toHaveBeenCalledWith(
                expect.stringContaining('squads vault check failed'),
                expect.objectContaining({
                    error: expect.objectContaining({ message: 'Squads vault check failed: malformed-body' }),
                }),
            );
        });

        it('should return unknown and warn when the vault check times out', async () => {
            vi.stubGlobal(
                'fetch',
                vi.fn().mockRejectedValue(new DOMException('The operation timed out.', 'TimeoutError')),
            );
            const dependencies = createDependencies();

            await expect(resolveSquadsMultisigReference(AUTHORITY, MAINNET, dependencies)).resolves.toEqual({
                reason: 'source_unavailable',
                status: 'unknown',
            });
            expect(dependencies.logger.warn).toHaveBeenCalledWith(
                expect.stringContaining('squads vault check failed'),
                expect.objectContaining({
                    error: expect.objectContaining({ message: 'Squads vault check failed: timeout' }),
                }),
            );
        });

        it('should return not_multisig when the vault check says the authority is not a vault', async () => {
            stubVaultCheckPayload(VAULT_NOT_FOUND_RESPONSE, 400);

            await expect(resolveSquadsMultisigReference(AUTHORITY, MAINNET, createDependencies())).resolves.toEqual({
                status: 'not_multisig',
            });
        });

        it('should return unknown and warn when the squads version is not recognized', async () => {
            stubSquadsVault('v5');
            const dependencies = createDependencies();

            await expect(resolveSquadsMultisigReference(AUTHORITY, MAINNET, dependencies)).resolves.toEqual({
                reason: 'source_unavailable',
                status: 'unknown',
            });
            expect(dependencies.logger.warn).toHaveBeenCalledWith(
                expect.stringContaining('squads vault check failed'),
                expect.objectContaining({
                    error: expect.objectContaining({
                        message: expect.stringContaining(
                            'Squads vault check failed: invalid-response: At path: metadata.version',
                        ),
                    }),
                }),
            );
        });
    });

    describe('v3 decode', () => {
        it('should return full v3 details from the decoded keys list', async () => {
            const fetchMock = stubSquadsVault('v3');
            const members = [
                'Pubkey1111111111111111111111111111111111111',
                'Pubkey2222222222222222222222222222222222222',
            ];
            const decodeAccountData = stubDecodedAccount({ keys: members, threshold: 2 });
            const dependencies = createDependencies(
                rawAccountProbe({ bytes: MULTISIG_BYTES, owner: SQUADS_V3_PROGRAM }),
            );

            await expect(resolveSquadsMultisigReference(AUTHORITY, MAINNET, dependencies)).resolves.toEqual({
                members,
                multisig_address: MULTISIG_ADDRESS,
                status: 'is_multisig',
                threshold: 2,
                version: 'v3',
            });
            expect(fetchMock).toHaveBeenCalledWith(
                getSquadsMultisigUrl(address(AUTHORITY)),
                expect.objectContaining({ signal: expect.any(AbortSignal) }),
            );
            expect(dependencies.fetchAccountInfo).toHaveBeenCalledWith(MULTISIG_ADDRESS, MAINNET, {
                encoding: 'base64',
            });
            expect(tryCreateIdlClientMock.mock.calls[0]?.[0]).toBe(squadsV3Idl);
            expect(decodeAccountData).toHaveBeenCalledWith(MULTISIG_BYTES);
            expect(dependencies.logger.warn).not.toHaveBeenCalled();
        });

        it.each([
            ['the v3 keys list is not an array', { keys: 'not-an-array', threshold: 2 }],
            ['v3 keys hold no string entries', { keys: [42, null], threshold: 2 }],
            ['the threshold is missing', { keys: ['Pubkey1111111111111111111111111111111111111'] }],
            ['the threshold is not positive', { keys: ['Pubkey1111111111111111111111111111111111111'], threshold: 0 }],
        ])('should return null details and warn when %s', async (_, decodedAccount) => {
            stubSquadsVault('v3');
            stubDecodedAccount(decodedAccount);
            const dependencies = createDependencies(
                rawAccountProbe({ bytes: MULTISIG_BYTES, owner: SQUADS_V3_PROGRAM }),
            );

            await expect(resolveSquadsMultisigReference(AUTHORITY, MAINNET, dependencies)).resolves.toEqual({
                members: null,
                multisig_address: MULTISIG_ADDRESS,
                status: 'is_multisig',
                threshold: null,
                version: 'v3',
            });
            expect(dependencies.logger.warn).toHaveBeenCalledWith(
                expect.stringContaining('squads multisig has no valid threshold or members'),
                { multisigAddress: MULTISIG_ADDRESS, upgradeAuthority: AUTHORITY, version: 'v3' },
            );
        });
    });

    describe('v4 decode', () => {
        it('should return full v4 details from the decoded members list', async () => {
            stubSquadsVault('v4');
            stubDecodedAccount({
                members: [{ key: 'Mem111', permissions: 7 }, { key: 'Mem222' }],
                threshold: 3,
            });

            await expect(resolveSquadsMultisigReference(AUTHORITY, MAINNET, createDependencies())).resolves.toEqual({
                members: ['Mem111', 'Mem222'],
                multisig_address: MULTISIG_ADDRESS,
                status: 'is_multisig',
                threshold: 3,
                version: 'v4',
            });
            expect(tryCreateIdlClientMock.mock.calls[0]?.[0]).toBe(squadsV4Idl);
        });

        it('should filter malformed v4 member entries', async () => {
            stubSquadsVault('v4');
            stubDecodedAccount({
                members: ['not-a-record', { permissions: 1 }, { key: 'Mem111' }],
                threshold: 1,
            });

            await expect(resolveSquadsMultisigReference(AUTHORITY, MAINNET, createDependencies())).resolves.toEqual({
                members: ['Mem111'],
                multisig_address: MULTISIG_ADDRESS,
                status: 'is_multisig',
                threshold: 1,
                version: 'v4',
            });
        });
    });

    describe('account decode failures', () => {
        it.each([
            ['v4', 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA'],
            ['v3', SQUADS_V4_PROGRAM],
        ])(
            'should return unknown and warn without a decode when the %s multisig account has another owner',
            async (version, owner) => {
                stubSquadsVault(version);
                const decodeAccountData = stubDecodedAccount({ members: [{ key: 'Mem111' }], threshold: 1 });
                const dependencies = createDependencies(rawAccountProbe({ bytes: MULTISIG_BYTES, owner }));

                await expect(resolveSquadsMultisigReference(AUTHORITY, MAINNET, dependencies)).resolves.toEqual({
                    reason: 'source_unavailable',
                    status: 'unknown',
                });
                expect(decodeAccountData).not.toHaveBeenCalled();
                expect(dependencies.logger.warn).toHaveBeenCalledWith(
                    expect.stringContaining('squads multisig resolve failed'),
                    expect.objectContaining({
                        error: expect.objectContaining({
                            message: `squads multisig account is not owned by the squads ${version} program`,
                        }),
                    }),
                );
            },
        );

        it('should return unknown and warn when the multisig account is not found', async () => {
            stubSquadsVault('v4');
            const dependencies = createDependencies(notFoundAccountProbe());

            await expect(resolveSquadsMultisigReference(AUTHORITY, MAINNET, dependencies)).resolves.toEqual({
                reason: 'source_unavailable',
                status: 'unknown',
            });
            expect(dependencies.logger.warn).toHaveBeenCalledWith(
                expect.stringContaining('squads multisig resolve failed'),
                expect.objectContaining({ upgradeAuthority: AUTHORITY }),
            );
        });

        it('should return unknown when the account probe has no raw data bytes', async () => {
            stubSquadsVault('v4');
            const dependencies = createDependencies(
                parsedAccountProbe({ owner: SQUADS_V4_PROGRAM, parsed: { type: 'other' }, program: 'unknown' }),
            );

            await expect(resolveSquadsMultisigReference(AUTHORITY, MAINNET, dependencies)).resolves.toEqual({
                reason: 'source_unavailable',
                status: 'unknown',
            });
        });

        it('should return unknown when the idl client cannot be created', async () => {
            stubSquadsVault('v3');
            tryCreateIdlClientMock.mockReturnValue([{ code: 42 }, undefined]);
            const dependencies = createDependencies(
                rawAccountProbe({ bytes: MULTISIG_BYTES, owner: SQUADS_V3_PROGRAM }),
            );

            await expect(resolveSquadsMultisigReference(AUTHORITY, MAINNET, dependencies)).resolves.toEqual({
                reason: 'source_unavailable',
                status: 'unknown',
            });
        });

        it('should return unknown when account decode fails', async () => {
            stubSquadsVault('v4');
            const decodeAccountData = vi.fn().mockReturnValue([{ code: 7 }, undefined]);
            tryCreateIdlClientMock.mockReturnValue([undefined, { decodeAccountData }]);

            await expect(resolveSquadsMultisigReference(AUTHORITY, MAINNET, createDependencies())).resolves.toEqual({
                reason: 'source_unavailable',
                status: 'unknown',
            });
        });

        it('should return unknown when fetchAccountInfo rejects', async () => {
            stubSquadsVault('v3');
            const dependencies = {
                fetchAccountInfo: vi.fn().mockRejectedValue(new Error('RPC timeout')),
                logger: createLoggerMock(),
            };

            await expect(resolveSquadsMultisigReference(AUTHORITY, MAINNET, dependencies)).resolves.toEqual({
                reason: 'source_unavailable',
                status: 'unknown',
            });
        });
    });
});
