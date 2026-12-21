import { TokenAmountStruct } from '@entities/token-amount';
import { SYSTEM_PROGRAM_ADDRESS } from '@solana-program/system';
import { AddressFromString } from '@validators/pubkey';
import type { Infer } from 'superstruct';
import { assign, literal, min, number, optional, refine, string, type } from 'superstruct';

const positiveNumber = min(number(), 0, { exclusive: true });

const positiveTokenAmount = refine(TokenAmountStruct, 'positiveTokenAmount', ({ amount }) => amount > 0n);

export const BaseTransferPayload = type({
    date: number(),
    fee: number(),
    receiver: AddressFromString,
    sender: AddressFromString,
    total: positiveNumber,
});

export type ValidatedTransferPayload = Infer<typeof BaseTransferPayload>;

export type BaseRawTransferPayload = Partial<ValidatedTransferPayload>;

export const SolTransferPayload = assign(BaseTransferPayload, type({}));

export const TokenTransferPayload = assign(
    BaseTransferPayload,
    type({
        mint: string(),
        total: positiveTokenAmount,
    }),
);

export const SolTransferParsedSchema = type({
    info: type({
        destination: AddressFromString,
        lamports: optional(number()),
        source: optional(AddressFromString),
    }),
    type: literal('transfer'),
});

export const SystemTransferInstructionSchema = type({
    parsed: SolTransferParsedSchema,
    programAddress: literal(SYSTEM_PROGRAM_ADDRESS),
});
