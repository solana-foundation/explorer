import { makeAccount } from '@entities/account/__fixtures__/account';
import type { CodamaIdl } from '@entities/idl';
import epochStakesIdl from '@entities/idl/mocks/codama/codama-1.8.0-Stakes3chUwJJn6hX3Ts5oBP9nJCjd6HRRLyFa1mzYH.json';
import {
    address,
    getAddressEncoder,
    getArrayEncoder,
    getStructEncoder,
    getU16Encoder,
    getU64Encoder,
} from '@solana/kit';
import { PublicKey } from '@solana/web3.js';

import { concatBytes } from '@/app/shared/lib/bytes';

/**
 * The epoch stakes IDL as published on-chain: one account type without a discriminator, whose `stakes` and
 * `addresses` arrays both take their length from the `count` header field.
 */
export const EPOCH_STAKES_IDL = epochStakesIdl as unknown as CodamaIdl;

/** The three largest entries of the mainnet account `9rWmn3hLqDRk1o336UPsqCi7hsBys2mAdRcDtMPWDQVa` at epoch 1125. */
export const EPOCH_STAKES_ENTRIES = [
    { address: address('CcaHc2L43ZWjwCHART3oZoJvHLAe9hzT2DJNUpBzoTN1'), stake: 17_199_038_119_079_590n },
    { address: address('he1iusunGwqrNtafDtLdhsUQDFvo13z9sUa36PauBtk'), stake: 16_292_571_469_470_232n },
    { address: address('3N7s9zXMZ4QqvHQR15t5GNHyqc89KduzMP7423eWiD5g'), stake: 11_144_504_655_604_976n },
] as const;

const HEADER_ENCODER = getStructEncoder([
    ['epoch', getU64Encoder()],
    ['totalStake', getU64Encoder()],
    ['count', getU16Encoder()],
    ['supermajorityIndex', getU16Encoder()],
    ['agSlowIndex', getU16Encoder()],
    ['agFastIndex', getU16Encoder()],
]);
const STAKES_ENCODER = getArrayEncoder(getU64Encoder(), { size: 'remainder' });
const ADDRESSES_ENCODER = getArrayEncoder(getAddressEncoder(), { size: 'remainder' });

// The on-chain account is preallocated, so zero bytes follow the last address.
const PADDING = new Uint8Array(16);

export function makeEpochStakesAccount({
    entries = EPOCH_STAKES_ENTRIES,
}: { entries?: ReadonlyArray<{ address: string; stake: bigint }> } = {}) {
    const header = HEADER_ENCODER.encode({
        agFastIndex: 2,
        agSlowIndex: 1,
        count: entries.length,
        epoch: 1125n,
        supermajorityIndex: 1,
        totalStake: entries.reduce((total, entry) => total + entry.stake, 0n),
    });
    const stakes = STAKES_ENCODER.encode(entries.map(entry => entry.stake));
    const addresses = ADDRESSES_ENCODER.encode(entries.map(entry => address(entry.address)));
    return makeAccount({
        data: {
            raw: concatBytes(Uint8Array.from(header), Uint8Array.from(stakes), Uint8Array.from(addresses), PADDING),
        },
        owner: new PublicKey(EPOCH_STAKES_IDL.program.publicKey),
    });
}
