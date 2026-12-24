import { addressFromSeed, blockhashFromSeed, signatureFromSeed, transactionIdFromSeed } from '@explorer/utils/testing';
import { type Address, address } from '@solana/kit';
import { SYSTEM_PROGRAM_ADDRESS } from '@solana-program/system';
import { TOKEN_PROGRAM_ADDRESS } from '@solana-program/token';

// Sysvars, the vote, stake, config and address lookup table programs and the wrapped-SOL mint have no
// @solana-program client here, so they stay literals.
export const gen: {
    address: typeof addressFromSeed;
    blockhash: typeof blockhashFromSeed;
    signature: typeof signatureFromSeed;
    transactionId: typeof transactionIdFromSeed;
} & Record<
    | 'addressLookupTableProgram'
    | 'configProgram'
    | 'stakeProgram'
    | 'sysvarClock'
    | 'sysvarRent'
    | 'systemProgram'
    | 'tokenProgram'
    | 'voteProgram'
    | 'wrappedSol',
    Address
> = {
    address: addressFromSeed,
    addressLookupTableProgram: address('AddressLookupTab1e1111111111111111111111111'),
    blockhash: blockhashFromSeed,
    configProgram: address('Config1111111111111111111111111111111111111'),
    signature: signatureFromSeed,
    stakeProgram: address('Stake11111111111111111111111111111111111111'),
    sysvarClock: address('SysvarC1ock11111111111111111111111111111111'),
    sysvarRent: address('SysvarRent111111111111111111111111111111111'),
    systemProgram: SYSTEM_PROGRAM_ADDRESS,
    tokenProgram: TOKEN_PROGRAM_ADDRESS,
    transactionId: transactionIdFromSeed,
    voteProgram: address('Vote111111111111111111111111111111111111111'),
    wrappedSol: address('So11111111111111111111111111111111111111112'),
};
