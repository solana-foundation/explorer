import {
    type Address,
    fixDecoderSize,
    type FixedSizeDecoder,
    getAddressDecoder,
    getArrayDecoder,
    getBytesDecoder,
    getLiteralUnionDecoder,
    getStructDecoder,
    getU32Decoder,
    getU64Decoder,
    type ReadonlyUint8Array,
} from '@solana/kit';

import { invariant } from '@/app/shared/lib/invariant';

export type ConcurrentMerkleTreeAccount = {
    authority: Address;
    canopyDepth: number;
    creationSlot: bigint;
    currentRoot: Address;
    maxBufferSize: number;
    maxDepth: number;
    rightMostIndex: number;
    sequenceNumber: bigint;
};

export function decodeConcurrentMerkleTreeAccount(data: ReadonlyUint8Array): ConcurrentMerkleTreeAccount {
    const headerDecoder = getConcurrentMerkleTreeHeaderDecoder();
    const header = headerDecoder.decode(data);
    const treeDecoder = getConcurrentMerkleTreeDecoder(header.maxDepth, header.maxBufferSize);
    const tree = treeDecoder.decode(data, headerDecoder.fixedSize);
    const currentChangeLog = tree.changeLogs[Number(tree.activeIndex)];
    invariant(currentChangeLog, 'Active index is outside the change log buffer');

    return {
        authority: header.authority,
        canopyDepth: getCanopyDepth(data.length - headerDecoder.fixedSize - treeDecoder.fixedSize),
        creationSlot: header.creationSlot,
        currentRoot: getAddressDecoder().decode(currentChangeLog.root),
        maxBufferSize: header.maxBufferSize,
        maxDepth: header.maxDepth,
        rightMostIndex: tree.rightMostPath.index,
        sequenceNumber: tree.sequenceNumber,
    };
}

const NODE_SIZE = 32;

function getCanopyDepth(canopyByteLength: number): number {
    const canopyDepth = Math.log2(canopyByteLength / NODE_SIZE + 2) - 1;
    invariant(Number.isInteger(canopyDepth), 'Bytes after the tree do not form a canopy');
    return canopyDepth;
}

type ConcurrentMerkleTreeHeader = {
    accountType: 'ConcurrentMerkleTree' | 'Uninitialized';
    authority: Address;
    creationSlot: bigint;
    headerVersion: 'V1';
    maxBufferSize: number;
    maxDepth: number;
    padding: ReadonlyUint8Array;
};

function getConcurrentMerkleTreeHeaderDecoder(): FixedSizeDecoder<ConcurrentMerkleTreeHeader> {
    return getStructDecoder([
        ['accountType', getLiteralUnionDecoder(['Uninitialized', 'ConcurrentMerkleTree'])],
        ['headerVersion', getLiteralUnionDecoder(['V1'])],
        ['maxBufferSize', getU32Decoder()],
        ['maxDepth', getU32Decoder()],
        ['authority', getAddressDecoder()],
        ['creationSlot', getU64Decoder()],
        ['padding', fixDecoderSize(getBytesDecoder(), 6)],
    ]);
}

type ChangeLog = { index: number; padding: number; pathNodes: ReadonlyUint8Array[]; root: ReadonlyUint8Array };

type Path = { index: number; leaf: ReadonlyUint8Array; padding: number; proof: ReadonlyUint8Array[] };

type ConcurrentMerkleTree = {
    activeIndex: bigint;
    bufferSize: bigint;
    changeLogs: ChangeLog[];
    rightMostPath: Path;
    sequenceNumber: bigint;
};

function getConcurrentMerkleTreeDecoder(
    maxDepth: number,
    maxBufferSize: number,
): FixedSizeDecoder<ConcurrentMerkleTree> {
    const nodeDecoder = fixDecoderSize(getBytesDecoder(), NODE_SIZE);
    const changeLogDecoder = getStructDecoder([
        ['root', nodeDecoder],
        ['pathNodes', getArrayDecoder(nodeDecoder, { size: maxDepth })],
        ['index', getU32Decoder()],
        ['padding', getU32Decoder()],
    ]);
    return getStructDecoder([
        ['sequenceNumber', getU64Decoder()],
        ['activeIndex', getU64Decoder()],
        ['bufferSize', getU64Decoder()],
        ['changeLogs', getArrayDecoder(changeLogDecoder, { size: maxBufferSize })],
        [
            'rightMostPath',
            getStructDecoder([
                ['proof', getArrayDecoder(nodeDecoder, { size: maxDepth })],
                ['leaf', nodeDecoder],
                ['index', getU32Decoder()],
                ['padding', getU32Decoder()],
            ]),
        ],
    ]);
}
