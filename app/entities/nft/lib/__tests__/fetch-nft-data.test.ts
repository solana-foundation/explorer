import {
    getMasterEditionAddress,
    getMasterEditionCodec,
    getMetadataAddress,
    getMetadataCodec,
    Key,
} from '@explorer/decoder-mpl-token-metadata';
import { address, some } from '@solana/kit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { makeAccountRpc, makeFailingRpc, makeRateLimitedRpc } from '../../__fixtures__/account-rpc';
import { makeMetadata } from '../../__fixtures__/make-nft-data';
import { fetchNftData } from '../fetch-nft-data';

const MINT = address('83wYWk67EUBsRCRpuJmym3duQkaUJCmjCM9VBFkNW5zD');
const JSON_BODY = { image: 'https://example.com/image.png', name: 'Glaceon Vmax' };

describe('fetchNftData', () => {
    beforeEach(() => {
        vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify(JSON_BODY))));
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.useRealTimers();
    });

    it('should return the decoded metadata, edition info and JSON of a mint', async () => {
        const metadata = makeMetadata({ mint: MINT, uri: 'https://example.com/nft.json' });
        const masterEdition = { key: Key.MasterEditionV2, maxSupply: some(0n), supply: 0n };
        const rpc = makeAccountRpc(
            new Map([
                [await getMetadataAddress(MINT), getMetadataCodec().encode(metadata)],
                [await getMasterEditionAddress(MINT), getMasterEditionCodec().encode(masterEdition)],
            ]),
        );

        await expect(fetchNftData(rpc, MINT)).resolves.toEqual({
            editionInfo: { edition: undefined, masterEdition },
            json: JSON_BODY,
            metadata,
        });
    });

    it('should read the metadata account again when the RPC rate limits the first read', async () => {
        vi.useFakeTimers().setTimerTickMode('nextTimerAsync');
        const metadata = makeMetadata({ mint: MINT });
        const rpc = makeRateLimitedRpc(
            new Map([[await getMetadataAddress(MINT), getMetadataCodec().encode(metadata)]]),
        );

        await expect(fetchNftData(rpc, MINT)).resolves.toMatchObject({ metadata });
    });

    it.each([
        ['the mint has no metadata account', makeAccountRpc(new Map())],
        ['the RPC call fails', makeFailingRpc()],
    ])('should return undefined when %s', async (_, rpc) => {
        await expect(fetchNftData(rpc, MINT)).resolves.toBeUndefined();
    });
});
