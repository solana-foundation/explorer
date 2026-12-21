import { gen } from '@__fixtures__/gen';
import { LEGACY_TOKEN_SWAP_PROGRAM_IDS } from '@explorer/decoder-token-swap/detection';
import { MEMO_PROGRAM_ADDRESS, SUPPORTED_MEMO_PROGRAM_ADDRESSES } from '@solana-program/memo';
import { Cluster, CLUSTERS } from '@utils/cluster';
import { PROGRAM_NAMES } from '@utils/programs';
import { describe, expect, it } from 'vitest';

import { programLabel, programLabelOrIdlName } from '../tx';

describe('programLabel', () => {
    it('should name every Memo program deployment on every cluster', () => {
        const unnamed = SUPPORTED_MEMO_PROGRAM_ADDRESSES.filter(address =>
            CLUSTERS.some(cluster => programLabel(address, cluster) === undefined),
        );

        expect(unnamed).toEqual([]);
    });

    it('should name MEMO_PROGRAM_ADDRESS PROGRAM_NAMES.MEMO', () => {
        expect(programLabel(MEMO_PROGRAM_ADDRESS, Cluster.Devnet)).toBe(PROGRAM_NAMES.MEMO);
    });

    it('should name each legacy Token Swap id PROGRAM_NAMES.SWAP only on the clusters that list it', () => {
        const { devnet, mainnet, testnet } = LEGACY_TOKEN_SWAP_PROGRAM_IDS;
        const listed = new Map<Cluster, readonly string[]>([
            [Cluster.Devnet, devnet],
            [Cluster.Mainnet, mainnet],
            [Cluster.Testnet, testnet],
        ]);
        const addresses = [...new Set([...devnet, ...mainnet, ...testnet])];

        const wrong = addresses.flatMap(address =>
            CLUSTERS.filter(cluster => {
                const expected = listed.get(cluster)?.includes(address) ? PROGRAM_NAMES.SWAP : undefined;
                return programLabel(address, cluster) !== expected;
            }).map(cluster => `${address} on ${cluster}`),
        );

        expect(wrong).toEqual([]);
    });

    it('should name the legacy Token Swap id deployed on mainnet and testnet on both clusters', () => {
        const address = '2n2dsFSgmPcZ8jkmBZLGUM2nzuFqcBGQ3JEEj6RJJcEg';

        expect([Cluster.Mainnet, Cluster.Testnet].map(cluster => programLabel(address, cluster))).toEqual([
            PROGRAM_NAMES.SWAP,
            PROGRAM_NAMES.SWAP,
        ]);
    });
});

describe('programLabelOrIdlName', () => {
    const MARINADE = 'MarBmsSgKXdrN1egZf5sqe1TMai9K1rChYNDJgjq7aD';

    it('should keep the label over the IDL name on a cluster that labels the program', () => {
        expect(
            programLabelOrIdlName({ address: MARINADE, cluster: Cluster.Mainnet, idlName: 'Marinade Finance' }),
        ).toBe(PROGRAM_NAMES.MARINADE);
    });

    it('should take the IDL name on a cluster that does not label the program', () => {
        expect(programLabelOrIdlName({ address: MARINADE, cluster: Cluster.Devnet, idlName: 'Marinade Finance' })).toBe(
            'Marinade Finance',
        );
    });

    it('should return undefined for an unlabeled program with no IDL name', () => {
        expect(programLabelOrIdlName({ address: gen.address(1), cluster: Cluster.Mainnet, idlName: undefined })).toBe(
            undefined,
        );
    });
});
