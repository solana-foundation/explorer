import { Cluster } from '@/app/utils/cluster';

import { parseClusterId, type QueryCluster } from './cluster';

export type CompositeSignature = {
    signature: string;
    version?: string | undefined;
    cluster?: QueryCluster | undefined;
};

export function parseCompositeSignature(composite: string): CompositeSignature {
    // Format: {signature} or {signature}-{version} or {signature}-{version}-{clusterId}
    // Signature is base58, doesn't contain '-'
    const parts = composite.split('-');
    const signature = parts[0];
    if (signature === undefined) throw new Error('split returned no parts');

    if (parts.length === 1) {
        return { signature };
    }

    if (parts.length === 2) {
        return { signature, version: parts[1] };
    }

    // 3+ parts: signature-version-clusterId
    return {
        cluster: parseClusterId(parts[2]),
        signature,
        version: parts[1],
    };
}

export function buildCompositeSignature(signature: string, version?: string, cluster?: Cluster): string {
    const parts = [signature];

    if (version) {
        parts.push(version);
    }

    if (cluster !== undefined && cluster !== Cluster.Mainnet) {
        if (!version) parts.push(''); // placeholder for version
        parts.push(String(cluster));
    }

    return parts.join('-');
}
