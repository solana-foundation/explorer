import {
    type Edition,
    getEditionCodec,
    getMasterEditionAddress,
    getMasterEditionCodec,
    Key,
    type MasterEdition,
} from '@explorer/decoder-mpl-token-metadata';
import { address, none, type ReadonlyUint8Array, some } from '@solana/kit';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { makeAccountRpc, makeFailingRpc, makeRateLimitedRpc } from '../../__fixtures__/account-rpc';
import { makeMetadata } from '../../__fixtures__/make-nft-data';
import getEditionInfo from '../get-edition-info';

const PRINT_MINT = address('83wYWk67EUBsRCRpuJmym3duQkaUJCmjCM9VBFkNW5zD');
const MASTER_MINT = address('J1S9H3QjnRtBbbuD4HjPV6RpRhwuk4zKbxsnCHuTgh9w');
const MASTER_EDITION: MasterEdition = { key: Key.MasterEditionV2, maxSupply: some(10n), supply: 3n };

describe('getEditionInfo', () => {
    afterEach(() => {
        vi.useRealTimers();
    });

    it.each([
        ['the edition account is missing', makeAccountRpc(new Map())],
        ['the RPC call fails', makeFailingRpc()],
    ])('should return empty edition info when %s', async (_, rpc) => {
        await expect(getEditionInfo(rpc, makeMetadata({ mint: MASTER_MINT }))).resolves.toEqual({
            edition: undefined,
            masterEdition: undefined,
        });
    });

    it('should return the master edition of a master mint', async () => {
        const masterEditionAddress = await getMasterEditionAddress(MASTER_MINT);
        const openEdition: MasterEdition = { key: Key.MasterEditionV1, maxSupply: none(), supply: 5n };
        const rpc = makeAccountRpc(new Map([[masterEditionAddress, encodeMasterEdition(openEdition)]]));

        await expect(getEditionInfo(rpc, makeMetadata({ mint: MASTER_MINT }))).resolves.toEqual({
            edition: undefined,
            masterEdition: openEdition,
        });
    });

    it.each([
        ['the RPC responds to each read', makeAccountRpc],
        ['the RPC rate limits the first read of each account', makeRateLimitedRpc],
    ])('should return a print edition with its parent master edition when %s', async (_, makeRpc) => {
        vi.useFakeTimers().setTimerTickMode('nextTimerAsync');
        const parent = await getMasterEditionAddress(MASTER_MINT);
        const print: Edition = { edition: 2n, key: Key.EditionV1, parent };
        const rpc = makeRpc(
            new Map([
                [await getMasterEditionAddress(PRINT_MINT), getEditionCodec().encode(print)],
                [parent, encodeMasterEdition(MASTER_EDITION)],
            ]),
        );

        await expect(getEditionInfo(rpc, makeMetadata({ mint: PRINT_MINT }))).resolves.toEqual({
            edition: print,
            masterEdition: MASTER_EDITION,
        });
    });

    it('should return empty edition info when the parent master edition is missing', async () => {
        const print: Edition = { edition: 2n, key: Key.EditionV1, parent: await getMasterEditionAddress(MASTER_MINT) };
        const rpc = makeAccountRpc(
            new Map([[await getMasterEditionAddress(PRINT_MINT), getEditionCodec().encode(print)]]),
        );

        await expect(getEditionInfo(rpc, makeMetadata({ mint: PRINT_MINT }))).resolves.toEqual({
            edition: undefined,
            masterEdition: undefined,
        });
    });
});

function encodeMasterEdition(masterEdition: MasterEdition): ReadonlyUint8Array {
    return getMasterEditionCodec().encode(masterEdition);
}
