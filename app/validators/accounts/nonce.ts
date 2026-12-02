import { PublicKeyFromString } from '@validators/pubkey';
import { enums, type Infer, string, type } from 'superstruct';

export type NonceAccountType = Infer<typeof NonceAccountType>;
export const NonceAccountType = enums(['uninitialized', 'initialized']);

export type NonceAccountInfo = Infer<typeof NonceAccountInfo>;
export const NonceAccountInfo = type({
    authority: PublicKeyFromString,
    blockhash: string(),
    feeCalculator: type({
        lamportsPerSignature: string(),
    }),
});

export type NonceAccount = Infer<typeof NonceAccount>;
export const NonceAccount = type({
    info: NonceAccountInfo,
    type: NonceAccountType,
});
