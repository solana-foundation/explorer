import { address } from '@solana/kit';
import { describe, expect, it } from 'vitest';

import { decodeConcurrentMerkleTreeAccount } from '../decode-concurrent-merkle-tree-account';
import { TREE_WITH_CANOPY_DATA, TREE_WITHOUT_CANOPY_DATA } from '../testing';

describe('decodeConcurrentMerkleTreeAccount', () => {
    it('should decode a mainnet tree without a canopy', () => {
        expect(decodeConcurrentMerkleTreeAccount(TREE_WITHOUT_CANOPY_DATA)).toEqual({
            authority: address('AqBRpdrYczKEusM6AAktuH11c668G5m2sinqtAXJ6afV'),
            canopyDepth: 0,
            creationSlot: 393_350_620n,
            currentRoot: address('6d9djPUDEKsqn3niGPXnEsYq7PoVVJeZCUne2HZn6FfG'),
            maxBufferSize: 8,
            maxDepth: 3,
            rightMostIndex: 5,
            sequenceNumber: 77n,
        });
    });

    it('should read the canopy depth from the bytes after the tree', () => {
        expect(decodeConcurrentMerkleTreeAccount(TREE_WITH_CANOPY_DATA)).toEqual({
            authority: address('7AaA9ZqvQEYkphtrkaBBkvHAGQCmk4DZmsg4x8djVgAG'),
            canopyDepth: 2,
            creationSlot: 316_706_168n,
            currentRoot: address('HtWcexM4BuAbXWU1FJ8rAXGonDoGpqTSoLtFgWiSTo6G'),
            maxBufferSize: 8,
            maxDepth: 3,
            rightMostIndex: 8,
            sequenceNumber: 12n,
        });
    });

    it.each([
        [
            'trailing bytes that are not a whole canopy',
            Uint8Array.from([...TREE_WITHOUT_CANOPY_DATA, ...new Uint8Array(32)]),
        ],
        ['a header version other than V1', withByte(TREE_WITHOUT_CANOPY_DATA, 1, 1)],
        ['an unknown account type', withByte(TREE_WITHOUT_CANOPY_DATA, 0, 2)],
        ['data shorter than the tree', TREE_WITHOUT_CANOPY_DATA.slice(0, 100)],
        ['empty data', new Uint8Array()],
        ['an active index outside the change log buffer', withByte(TREE_WITHOUT_CANOPY_DATA, 64, 8)],
    ])('should reject %s', (_, data) => {
        expect(() => decodeConcurrentMerkleTreeAccount(data)).toThrow();
    });
});

function withByte(data: Uint8Array, index: number, value: number): Uint8Array {
    const copy = data.slice();
    copy[index] = value;
    return copy;
}
