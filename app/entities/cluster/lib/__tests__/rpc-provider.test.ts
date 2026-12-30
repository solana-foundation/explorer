import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Cluster, clusterSelection, clusterTarget, type ServerCluster, serverClusterTarget } from '../cluster';

const MAINNET_FLAG = 'NEXT_PUBLIC_RPC_PROVIDER_MAINNET_ENABLED';
const DEVNET_FLAG = 'NEXT_PUBLIC_RPC_PROVIDER_DEVNET_ENABLED';
const TESTNET_FLAG = 'NEXT_PUBLIC_RPC_PROVIDER_TESTNET_ENABLED';

const CUSTOM_FLAG = 'NEXT_PUBLIC_RPC_PROVIDER_CUSTOM_ENABLED';

const SOURCE_EXTENSIONS = ['.ts', '.tsx', '.js', '.jsx', '.mjs'];

const DEFAULTS: { cluster: ServerCluster; publicVar: string; serverVar: string; url: string }[] = [
    {
        cluster: Cluster.Mainnet,
        publicVar: 'NEXT_PUBLIC_MAINNET_RPC_URL',
        serverVar: 'MAINNET_RPC_URL',
        url: 'https://explorer-api.mainnet.solana.com',
    },
    {
        cluster: Cluster.Testnet,
        publicVar: 'NEXT_PUBLIC_TESTNET_RPC_URL',
        serverVar: 'TESTNET_RPC_URL',
        url: 'https://explorer-api.testnet.solana.com',
    },
    {
        cluster: Cluster.Devnet,
        publicVar: 'NEXT_PUBLIC_DEVNET_RPC_URL',
        serverVar: 'DEVNET_RPC_URL',
        url: 'https://explorer-api.devnet.solana.com',
    },
    {
        cluster: Cluster.Edgenet,
        publicVar: 'NEXT_PUBLIC_EDGENET_RPC_URL',
        serverVar: 'EDGENET_RPC_URL',
        url: 'https://edgenet.solana.com',
    },
];

beforeEach(() => {
    // Undefined, so a local `.env` cannot decide what a cluster resolves to.
    for (const { publicVar, serverVar } of DEFAULTS) {
        vi.stubEnv(publicVar, undefined);
        vi.stubEnv(serverVar, undefined);
    }
    vi.stubEnv(MAINNET_FLAG, undefined);
    vi.stubEnv(DEVNET_FLAG, undefined);
    vi.stubEnv(TESTNET_FLAG, undefined);
    vi.stubEnv(CUSTOM_FLAG, undefined);
});

afterEach(() => vi.unstubAllEnvs());

describe('provider flags', () => {
    // A flag read anywhere else becomes a condition that has to be found and deleted with it.
    it('should be named in one app file', () => {
        const appDir = path.resolve(__dirname, '../../../..');
        const files = readdirSync(appDir, { encoding: 'utf8', recursive: true }).filter(
            file => SOURCE_EXTENSIONS.includes(path.extname(file)) && !file.includes('__tests__'),
        );
        const readers = files.filter(file => {
            const source = readFileSync(path.join(appDir, file), 'utf8');
            return source.includes('NEXT_PUBLIC_RPC_PROVIDER_');
        });

        expect(readers).toEqual([path.join('entities', 'cluster', 'lib', 'rpc-provider.ts')]);
    });
});

describe('cluster targets', () => {
    it('should use the default provider for every cluster while every flag is off', () => {
        for (const { cluster, url } of DEFAULTS) {
            expect(targets(cluster)).toEqual(defaultTargets(url));
        }
    });

    it.each([
        { cluster: Cluster.Mainnet, flag: MAINNET_FLAG, name: 'mainnet' },
        { cluster: Cluster.Devnet, flag: DEVNET_FLAG, name: 'devnet' },
        { cluster: Cluster.Testnet, flag: TESTNET_FLAG, name: 'testnet' },
    ])('should change the provider of $name only, and no URL, when only its flag is on', ({ cluster, flag }) => {
        vi.stubEnv(flag, 'true');

        for (const row of DEFAULTS) {
            const provider = row.cluster === cluster ? 'adapting' : 'default';
            expect(targets(row.cluster)).toEqual({
                browser: { provider, url: row.url },
                server: { provider, url: row.url },
            });
        }
    });

    it('should not change a Custom selection while the flag of every public cluster is on', () => {
        vi.stubEnv(MAINNET_FLAG, 'true');
        vi.stubEnv(DEVNET_FLAG, 'true');
        vi.stubEnv(TESTNET_FLAG, 'true');

        expect(customTargetOf('https://custom.rpc.address')).toEqual({
            provider: 'default',
            url: 'https://custom.rpc.address',
        });
    });

    it('should change the provider of a Custom selection only, and no URL, when only its flag is on', () => {
        vi.stubEnv(CUSTOM_FLAG, 'true');

        expect(customTargetOf('https://custom.rpc.address')).toEqual({
            provider: 'adapting',
            url: 'https://custom.rpc.address',
        });
        for (const { cluster, url } of DEFAULTS) expect(targets(cluster)).toEqual(defaultTargets(url));
    });

    it.each(DEFAULTS)('should read $publicVar in the browser and $serverVar on the server', row => {
        vi.stubEnv(row.publicVar, 'https://browser.rpc.address');
        vi.stubEnv(row.serverVar, 'https://server.rpc.address');

        expect(targets(row.cluster)).toEqual({
            browser: { provider: 'default', url: 'https://browser.rpc.address' },
            server: { provider: 'default', url: 'https://server.rpc.address' },
        });
    });

    // The server reports a blank variable as unconfigured, so it must not resolve to the public endpoint.
    it.each([
        ['MAINNET_RPC_URL', Cluster.Mainnet],
        ['TESTNET_RPC_URL', Cluster.Testnet],
        ['DEVNET_RPC_URL', Cluster.Devnet],
    ] as const)('should keep a blank %s blank', (serverVar, cluster) => {
        vi.stubEnv(serverVar, '');

        expect(serverClusterTarget(cluster).url).toBe('');
    });
});

function customTargetOf(url: string) {
    return clusterTarget(clusterSelection(Cluster.Custom, url));
}

function targets(cluster: ServerCluster) {
    return { browser: clusterTarget({ cluster }), server: serverClusterTarget(cluster) };
}

function defaultTargets(url: string) {
    return { browser: { provider: 'default', url }, server: { provider: 'default', url } };
}
