import { makeAccount } from '@entities/account/__fixtures__/account';
import type { CodamaIdl } from '@entities/idl';
import epochStakesIdl from '@entities/idl/mocks/codama/codama-1.8.0-Stakes3chUwJJn6hX3Ts5oBP9nJCjd6HRRLyFa1mzYH.json';
import { getStructEncoder, getU16Encoder, getU64Encoder } from '@solana/kit';
import { PublicKey } from '@solana/web3.js';

import { concatBytes } from '@/app/shared/lib/bytes';

/** Declares one account type without a discriminator, whose last field is bytes up to the end of the account. */
export const EPOCH_STAKES_IDL = epochStakesIdl as unknown as CodamaIdl;

const HEADER_ENCODER = getStructEncoder([
    ['epoch', getU64Encoder()],
    ['totalStake', getU64Encoder()],
    ['count', getU16Encoder()],
    ['supermajorityIndex', getU16Encoder()],
    ['agSlowIndex', getU16Encoder()],
    ['agFastIndex', getU16Encoder()],
]);

export function makeEpochStakesAccount({ entries = new Uint8Array([1, 2, 3]) }: { entries?: Uint8Array } = {}) {
    const header = HEADER_ENCODER.encode({
        agFastIndex: 130,
        agSlowIndex: 57,
        count: 647,
        epoch: 1125n,
        supermajorityIndex: 73,
        totalStake: 416_717_191_152_718_848n,
    });
    return makeAccount({
        data: { raw: concatBytes(Uint8Array.from(header), entries) },
        owner: new PublicKey(EPOCH_STAKES_IDL.program.publicKey),
    });
}
