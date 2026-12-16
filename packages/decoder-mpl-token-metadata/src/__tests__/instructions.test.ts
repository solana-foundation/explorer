import { address, getBase64Encoder, none, some } from '@solana/kit';
import { describe, expect, it } from 'vitest';

import {
    getCreateMasterEditionV3InstructionDataCodec,
    getCreateMetadataAccountV3InstructionDataCodec,
    getCreateV1InstructionDataCodec,
    getMintNewEditionFromMasterEditionViaTokenInstructionDataCodec,
    getUpdateMetadataAccountV2InstructionDataCodec,
    TokenStandard,
} from '../index';
import { MPL_TOKEN_METADATA_PROGRAM_ADDRESS } from '../program-ids';
import { USDC_MINT } from './account-fixtures';

const bytes = (base64: string): Uint8Array => new Uint8Array(getBase64Encoder().encode(base64));

const CREATE_METADATA_ACCOUNT_V3 = bytes(
    'IQMAAABORlQBAAAATgEAAAB19AEBAQAAAMb6evO+2606PWXzaqvJdDGxu+TC0vbg5HymAgNFL11hAWQBAAabiFf+q4GE+2h/Y0YYwDXaxDncGus7VZig8AAAAAABAQECAAAAAAAAAAMAAAAAAAAAAQA=',
);

const CREATE_V1 = bytes(
    'KgADAAAATkZUAQAAAE4BAAAAdfQBAQEAAADG+nrzvtutOj1l82qryXQxsbvkwtL24OR8pgIDRS9dYQFkAAECAQAGm4hX/quBhPtof2NGGMA12sQ53BrrO1WYoPAAAAAAAQEBAgAAAAAAAAADAAAAAAAAAAEABAAAAAAAAAABC3BlsePRfEU4nVJ/awTDzVi4bHMaoP21SbbRvAP4KUYBBQEBBgAAAAAAAAA=',
);

const CREATORS = some([{ address: USDC_MINT, share: 100, verified: true }]);
const COLLECTION = some({ key: address('So11111111111111111111111111111111111111112'), verified: false });
const USES = some({ remaining: 2n, total: 3n, useMethod: 1 });

describe('getCreateMetadataAccountV3InstructionDataCodec', () => {
    it('should decode the metadata of a created account', () => {
        expect(getCreateMetadataAccountV3InstructionDataCodec().decode(CREATE_METADATA_ACCOUNT_V3)).toEqual({
            collectionDetails: none(),
            data: {
                collection: COLLECTION,
                creators: CREATORS,
                name: 'NFT',
                sellerFeeBasisPoints: 500,
                symbol: 'N',
                uri: 'u',
                uses: USES,
            },
            isMutable: true,
        });
    });
});

describe('getCreateV1InstructionDataCodec', () => {
    it('should decode the asset data of a created token', () => {
        expect(getCreateV1InstructionDataCodec().decode(CREATE_V1)).toEqual({
            collection: COLLECTION,
            collectionDetails: some({ __kind: 'V1', size: 4n }),
            creators: CREATORS,
            decimals: some(5),
            isMutable: true,
            name: 'NFT',
            primarySaleHappened: false,
            printSupply: some({ __kind: 'Limited', fields: [6n] }),
            ruleSet: some(MPL_TOKEN_METADATA_PROGRAM_ADDRESS),
            sellerFeeBasisPoints: 500,
            symbol: 'N',
            tokenStandard: TokenStandard.Fungible,
            uri: 'u',
            uses: USES,
        });
    });

    it('should reject a second discriminator byte other than 0', () => {
        const data = Uint8Array.of(42, 1, ...CREATE_V1.slice(2));

        expect(() => getCreateV1InstructionDataCodec().decode(data)).toThrow();
    });
});

describe('getUpdateMetadataAccountV2InstructionDataCodec', () => {
    it('should decode a new update authority', () => {
        const data = bytes('DwABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==');

        expect(getUpdateMetadataAccountV2InstructionDataCodec().decode(data)).toEqual({
            data: none(),
            isMutable: none(),
            newUpdateAuthority: some(address('11111111111111111111111111111111')),
            primarySaleHappened: none(),
        });
    });

    it('should decode the primary sale and mutable flags', () => {
        expect(getUpdateMetadataAccountV2InstructionDataCodec().decode(bytes('DwAAAQEBAA=='))).toEqual({
            data: none(),
            isMutable: some(false),
            newUpdateAuthority: none(),
            primarySaleHappened: some(true),
        });
    });
});

describe('getCreateMasterEditionV3InstructionDataCodec', () => {
    it.each([
        { data: 'EQFkAAAAAAAAAA==', maxSupply: some(100n) },
        { data: 'EQA=', maxSupply: none() },
    ])('should decode a max supply of $maxSupply.__option', ({ data, maxSupply }) => {
        expect(getCreateMasterEditionV3InstructionDataCodec().decode(bytes(data))).toEqual({ maxSupply });
    });

    it('should decode an option tag other than 0 or 1 as None', () => {
        const data = Uint8Array.of(17, 2, 100, 0, 0, 0, 0, 0, 0, 0);

        expect(getCreateMasterEditionV3InstructionDataCodec().decode(data)).toEqual({ maxSupply: none() });
    });
});

describe('getMintNewEditionFromMasterEditionViaTokenInstructionDataCodec', () => {
    it('should decode the edition number', () => {
        expect(getMintNewEditionFromMasterEditionViaTokenInstructionDataCodec().decode(bytes('CwcAAAAAAAAA'))).toEqual({
            mintNewEditionFromMasterEditionViaTokenArgs: { edition: 7n },
        });
    });
});

describe('instruction data that ends before its trailing options', () => {
    const tokenStandardEnd = 2 + (4 + 3) + (4 + 1) + (4 + 1) + 2 + (1 + 4 + 34) + 1 + 1 + 1;

    it.each([
        {
            absent: { data: none(), isMutable: none(), newUpdateAuthority: none(), primarySaleHappened: none() },
            codec: getUpdateMetadataAccountV2InstructionDataCodec(),
            data: Uint8Array.of(15),
            name: 'updateMetadataAccountV2',
        },
        {
            absent: { maxSupply: none() },
            codec: getCreateMasterEditionV3InstructionDataCodec(),
            data: Uint8Array.of(17),
            name: 'createMasterEditionV3',
        },
        {
            absent: { collectionDetails: none() },
            codec: getCreateMetadataAccountV3InstructionDataCodec(),
            data: CREATE_METADATA_ACCOUNT_V3.slice(0, -1),
            name: 'createMetadataAccountV3',
        },
        {
            absent: {
                collection: none(),
                collectionDetails: none(),
                decimals: none(),
                printSupply: none(),
                ruleSet: none(),
                uses: none(),
            },
            codec: getCreateV1InstructionDataCodec(),
            data: CREATE_V1.slice(0, tokenStandardEnd),
            name: 'createV1',
        },
    ])('should decode the absent options of $name as None', ({ absent, codec, data }) => {
        expect(codec.decode(data)).toMatchObject(absent);
    });
});
