import { gen } from '@__fixtures__/gen';
import { makeInstruction } from '@__fixtures__/instruction';
import { getCreateMetadataAccountV3InstructionDataCodec } from '@explorer/decoder-mpl-token-metadata';
import { MPL_TOKEN_METADATA_PROGRAM_ADDRESS } from '@explorer/decoder-mpl-token-metadata/program-ids';
import { none, type ReadonlyUint8Array } from '@solana/kit';
import type { PublicKey } from '@solana/web3.js';

export const KEYS = Array.from({ length: 20 }, (_, n) => gen.publicKey(n + 1));

export function tokenMetadataInstruction(data: ReadonlyUint8Array | number[], keys: PublicKey[] = []) {
    return makeInstruction({ data: Uint8Array.from(data), keys, programId: MPL_TOKEN_METADATA_PROGRAM_ADDRESS });
}

export function createMetadataAccountV3Data({ sellerFeeBasisPoints = 500, uri = 'https://example.com/nft.json' } = {}) {
    return getCreateMetadataAccountV3InstructionDataCodec().encode({
        collectionDetails: none(),
        data: {
            collection: none(),
            creators: none(),
            name: 'My NFT',
            sellerFeeBasisPoints,
            symbol: 'MNFT',
            uri,
            uses: none(),
        },
        isMutable: true,
    });
}
