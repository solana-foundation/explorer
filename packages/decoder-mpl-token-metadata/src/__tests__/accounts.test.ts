import { address, none, some } from '@solana/kit';
import { describe, expect, it } from 'vitest';

import {
    getEditionCodec,
    getMasterEditionAddress,
    getMasterEditionCodec,
    getMetadataAddress,
    getMetadataCodec,
    Key,
    TokenStandard,
} from '../index';
import {
    MAD_LADS_COLLECTION_MASTER_EDITION,
    MAD_LADS_COLLECTION_METADATA,
    PRINT_EDITION,
    PROGRAMMABLE_NFT_METADATA,
    USDC_METADATA,
    USDC_MINT,
} from './account-fixtures';

const RULE_SET = address('eBJLFYPxJmMGKuFwpDWkzxZeUrad92kZRC5BJLpzyT9');

describe('getMetadataCodec', () => {
    it('should decode a fungible metadata account without the NUL padding of its strings', () => {
        expect(getMetadataCodec().decode(USDC_METADATA)).toEqual({
            collection: none(),
            collectionDetails: none(),
            creators: none(),
            editionNonce: some(252),
            isMutable: true,
            key: Key.MetadataV1,
            mint: USDC_MINT,
            name: 'USD Coin',
            primarySaleHappened: false,
            programmableConfig: none(),
            sellerFeeBasisPoints: 0,
            symbol: 'USDC',
            tokenStandard: none(),
            updateAuthority: address('2wmVCSfPxGPjrnMMn7rchp4uaeoTqN39mXFC2zhPdri9'),
            uri: '',
            uses: none(),
        });
    });

    it('should decode the collection details and programmable config of a collection mint', () => {
        const metadata = getMetadataCodec().decode(MAD_LADS_COLLECTION_METADATA);

        expect(metadata).toMatchObject({
            collectionDetails: some({ __kind: 'V1', size: 9968n }),
            creators: some([
                { address: address('2RtGg6fsFiiF1EQzHqbd66AhW7R5bWeQGpTbv2UMkCdW'), share: 100, verified: true },
            ]),
            name: 'Mad Lads',
            programmableConfig: some({ __kind: 'V1', ruleSet: some(RULE_SET) }),
            sellerFeeBasisPoints: 500,
            tokenStandard: some(TokenStandard.ProgrammableNonFungible),
        });
    });

    it('should decode the verified collection of a collection item', () => {
        expect(getMetadataCodec().decode(PROGRAMMABLE_NFT_METADATA)).toMatchObject({
            collection: some({ key: address('CCryptWBYktukHDQ2vHGtVcmtjXxYzvw8XNVY64YN2Yf'), verified: true }),
            name: '2021 #041 Full Art/Glaceon Vmax',
            uses: none(),
        });
    });

    it('should read absent trailing options as None', () => {
        const isMutableEnd = 1 + 32 + 32 + (4 + 32) + (4 + 10) + (4 + 200) + 2 + 1 + 1 + 1;
        const metadata = getMetadataCodec().decode(USDC_METADATA.slice(0, isMutableEnd));

        expect(metadata).toMatchObject({
            collection: none(),
            collectionDetails: none(),
            editionNonce: none(),
            isMutable: true,
            programmableConfig: none(),
            tokenStandard: none(),
            uses: none(),
        });
    });

    it('should throw when the data ends inside a required field', () => {
        expect(() => getMetadataCodec().decode(USDC_METADATA.slice(0, 80))).toThrow();
    });
});

describe('getMasterEditionCodec', () => {
    it('should decode the supply and max supply of a master edition', () => {
        expect(getMasterEditionCodec().decode(MAD_LADS_COLLECTION_MASTER_EDITION)).toEqual({
            key: Key.MasterEditionV2,
            maxSupply: some(0n),
            supply: 0n,
        });
    });
});

describe('getEditionCodec', () => {
    it('should decode the parent and number of a print edition', () => {
        expect(getEditionCodec().decode(PRINT_EDITION)).toEqual({
            edition: 42n,
            key: Key.EditionV1,
            parent: USDC_MINT,
        });
    });
});

describe('getMetadataAddress', () => {
    it('should derive the metadata account of a mint', async () => {
        await expect(getMetadataAddress(USDC_MINT)).resolves.toBe('5x38Kp4hvdomTCnCrAny4UtMUt5rQBdB6px2K1Ui45Wq');
    });
});

describe('getMasterEditionAddress', () => {
    it('should derive the master edition account of a mint', async () => {
        await expect(getMasterEditionAddress(USDC_MINT)).resolves.toBe('A7FGB2kzjpDPRLMeqRLgW9XZ3JQ2RYRL4w5kUZv64ZB');
    });
});
