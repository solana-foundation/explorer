import { Key, type Metadata } from '@explorer/decoder-mpl-token-metadata';
import { address, none, some } from '@solana/kit';
import { SYSTEM_PROGRAM_ADDRESS } from '@solana-program/system';

import type { EditionInfo, NFTData, NftJson } from '../lib/types';

export function makeMetadata(overrides: Partial<Metadata> = {}): Metadata {
    return {
        collection: none(),
        collectionDetails: none(),
        creators: none(),
        editionNonce: some(255),
        isMutable: true,
        key: Key.MetadataV1,
        mint: SYSTEM_PROGRAM_ADDRESS,
        name: 'Test NFT',
        primarySaleHappened: false,
        programmableConfig: none(),
        sellerFeeBasisPoints: 500,
        symbol: 'TEST',
        tokenStandard: none(),
        updateAuthority: SYSTEM_PROGRAM_ADDRESS,
        uri: 'https://example.com/metadata.json',
        uses: none(),
        ...overrides,
    };
}

export function makeNftData(
    overrides: {
        name?: string;
        symbol?: string;
        isMutable?: boolean;
        primarySaleHappened?: boolean;
        editionInfo?: EditionInfo;
        collection?: { key: string; verified: boolean } | null;
        creators?: Array<{ address: string; verified: boolean; share: number }> | null;
        json?: NftJson | undefined;
    } = {},
): NFTData {
    const {
        name = 'Test NFT',
        symbol = 'TNFT',
        isMutable = true,
        primarySaleHappened = false,
        editionInfo = { edition: undefined, masterEdition: undefined },
        collection = null,
        creators = null,
    } = overrides;
    return {
        editionInfo,
        json: 'json' in overrides ? overrides.json : { image: 'https://example.com/image.png', name },
        metadata: makeMetadata({
            collection: collection ? some({ ...collection, key: address(collection.key) }) : none(),
            creators: creators ? some(creators.map(c => ({ ...c, address: address(c.address) }))) : none(),
            isMutable,
            name,
            primarySaleHappened,
            symbol,
            tokenStandard: some(0),
        }),
    };
}
