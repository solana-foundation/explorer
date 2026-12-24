// Ported from explorer-mcp's squads resolver. Asks the Squads multisig API (mainnet only), then decodes the
// multisig account with idl-decode over the bundled v3/v4 IDL stubs (no Anchor).
import type { SquadsVault, SquadsVersion } from '@explorer/decoder-squads/vault-check';
import { fetchSquadsVaultCheck, type SquadsVaultCheckResult } from '@explorer/decoder-squads/multisig-endpoint';
import { SQUADS_PROGRAM_ADDRESS } from '@explorer/decoder-squads/program-ids';
import { type IdlClient, tryCreateIdlClient } from '@explorer/idl-decode';
import { err, ok, type Result, toLoggedError } from '@explorer/utils';
import { isAddress } from '@solana/kit';

import type { SupportedCluster } from '../config.js';
import { type InspectorLogger, ns } from '../logger.js';
import { normalizeAccountProbe } from '../accounts/account-normalizer.js';
import { squadsV3Idl } from './idls/squads-v3.js';
import { squadsV4Idl } from './idls/squads-v4.js';
import { asRecord, asSafeNumeric, asString } from '../shared/parse-helpers.js';
import type { RpcClient } from '../rpc/rpc.js';
import type { MultisigReferenceResult } from './types.js';

export type SquadsMultisigDependencies = {
    fetchAccountInfo: RpcClient['fetchAccountInfo'];
    logger: InspectorLogger;
};

type MultisigDetails = { threshold: number; members: string[] };

async function fetchSquadsVault(authority: string): Promise<Result<SquadsVault | null>> {
    if (!isAddress(authority)) return err(new Error('Upgrade authority is not an address'));
    const vaultCheck = await fetchSquadsVaultCheck(authority);
    if (vaultCheck.kind === 'failed') {
        return err(new Error(`Squads vault check failed: ${describeFailedVaultCheck(vaultCheck)}`));
    }
    return ok(vaultCheck.kind === 'vault' ? vaultCheck.vault : null);
}

function describeFailedVaultCheck(vaultCheck: Extract<SquadsVaultCheckResult, { kind: 'failed' }>): string {
    switch (vaultCheck.reason) {
        case 'upstream-status':
            return `upstream-status ${vaultCheck.status}`;
        case 'invalid-response':
            // `toLoggedError` omits a dotted path from the message, as it does a host, so the path is joined with slashes.
            return `invalid-response at ${vaultCheck.validationError.path.join('/')}: ${vaultCheck.validationError.message}`;
        case 'unreachable':
            return `unreachable: ${toLoggedError(vaultCheck.error).message}`;
        case 'timeout':
        case 'malformed-body':
            return vaultCheck.reason;
    }
}

function createSquadsClient(version: SquadsVersion): IdlClient {
    const [error, client] = tryCreateIdlClient(version === 'v3' ? squadsV3Idl : squadsV4Idl);
    if (error) throw new Error(`squads ${version} idl rejected (code ${error.code})`);
    return client;
}

async function fetchDecodedMultisigAccount(
    version: SquadsVersion,
    multisigAddress: string,
    cluster: SupportedCluster,
    fetchAccountInfo: RpcClient['fetchAccountInfo'],
): Promise<Record<string, unknown>> {
    const probe = await fetchAccountInfo(multisigAddress, cluster, { encoding: 'base64' });
    const account = normalizeAccountProbe(multisigAddress, probe);
    if (!account?.rawDataBytes) throw new Error('squads multisig account not found');
    // The Squads API names the multisig address, and the IDL decoder checks only the discriminator.
    if (account.owner !== SQUADS_PROGRAM_ADDRESS[version]) {
        throw new Error(`squads multisig account is not owned by the squads ${version} program`);
    }

    const client = createSquadsClient(version);
    const [error, decoded] = client.decodeAccountData<Record<string, unknown>>(account.rawDataBytes);
    if (error) throw new Error(`squads ${version} multisig decode failed (code ${error.code})`);
    return decoded;
}

// V3 `Ms.keys` is pubkey[]; V4 `Multisig.members` is { key, permissions }[] — both land as base58 strings.
function extractMembers(version: SquadsVersion, account: Record<string, unknown>): string[] {
    const raw = version === 'v3' ? account['keys'] : account['members'];
    if (!Array.isArray(raw)) return [];
    return raw.flatMap(entry => {
        const key = version === 'v3' ? asString(entry) : asString(asRecord(entry)?.['key']);
        return key ? [key] : [];
    });
}

function toMultisigDetails(version: SquadsVersion, account: Record<string, unknown>): MultisigDetails | null {
    const threshold = asSafeNumeric(account['threshold']);
    if (typeof threshold !== 'number' || threshold <= 0) return null;

    const members = extractMembers(version, account);
    if (members.length === 0) return null;

    return { members, threshold };
}

export async function resolveSquadsMultisigReference(
    upgradeAuthority: string | null,
    cluster: SupportedCluster,
    dependencies: SquadsMultisigDependencies,
): Promise<MultisigReferenceResult> {
    const { fetchAccountInfo, logger } = dependencies;
    if (!upgradeAuthority) {
        return { status: 'not_multisig' };
    }

    // The Squads multisig API takes no cluster, and its answers match mainnet accounts.
    if (cluster !== 'mainnet-beta') {
        return { reason: 'source_unavailable', status: 'unknown' };
    }

    const [vaultCheckError, vault] = await fetchSquadsVault(upgradeAuthority);
    if (vaultCheckError) {
        logger.warn(ns('squads vault check failed'), { error: toLoggedError(vaultCheckError), upgradeAuthority });
        return { reason: 'source_unavailable', status: 'unknown' };
    }
    if (!vault) {
        return { status: 'not_multisig' };
    }

    try {
        const account = await fetchDecodedMultisigAccount(vault.version, vault.multisig, cluster, fetchAccountInfo);
        const details = toMultisigDetails(vault.version, account);
        if (!details) {
            logger.warn(ns('squads multisig has no valid threshold or members'), {
                multisigAddress: vault.multisig,
                upgradeAuthority,
                version: vault.version,
            });
        }

        return {
            members: details?.members ?? null,
            multisig_address: vault.multisig,
            status: 'is_multisig',
            threshold: details?.threshold ?? null,
            version: vault.version,
        };
    } catch (error) {
        logger.warn(ns('squads multisig resolve failed'), { error: toLoggedError(error), upgradeAuthority });
        return { reason: 'source_unavailable', status: 'unknown' };
    }
}
