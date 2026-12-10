import { keccak_256 } from '@noble/hashes/sha3';
import { address, bytesEqual, getAddressEncoder, type ReadonlyUint8Array } from '@solana/kit';

export function verifyMerkleProof({
    leaf,
    leafIndex,
    proof,
    root,
}: {
    leaf: string;
    leafIndex: number;
    proof: readonly string[];
    root: string;
}): boolean {
    if (!Number.isInteger(leafIndex) || leafIndex < 0 || leafIndex >= 2 ** proof.length) return false;
    const computedRoot = proof.reduce(
        (node, sibling, level) =>
            ((leafIndex >> level) & 1) === 0 ? hashPair(node, toNode(sibling)) : hashPair(toNode(sibling), node),
        toNode(leaf),
    );
    return bytesEqual(computedRoot, toNode(root));
}

function hashPair(left: ReadonlyUint8Array, right: ReadonlyUint8Array): ReadonlyUint8Array {
    return keccak_256(new Uint8Array([...left, ...right]));
}

function toNode(base58: string): ReadonlyUint8Array {
    return getAddressEncoder().encode(address(base58));
}
