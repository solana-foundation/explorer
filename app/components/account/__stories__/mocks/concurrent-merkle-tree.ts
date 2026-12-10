import type { ConcurrentMerkleTreeAccount } from '@explorer/decoder-account-compression';
import { address } from '@solana/kit';

export const CONCURRENT_MERKLE_TREE_ACCOUNT: ConcurrentMerkleTreeAccount = {
    authority: address('Bu1bGgCCCH1WrYzLBh3J4DBjGNm9RcjC9d2DBYbR1bu1'),
    canopyDepth: 0,
    creationSlot: 261_967_139n,
    currentRoot: address('11111111111111111111111111111111'),
    maxBufferSize: 8,
    maxDepth: 5,
    rightMostIndex: 3,
    sequenceNumber: 42n,
};
