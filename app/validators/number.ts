import { isDigits } from '@shared/lib/digits';
import { bigint, coerce, integer, min, number, refine, string, union } from 'superstruct';

export const BigIntFromString = coerce(bigint(), string(), (value): bigint => {
    if (typeof value === 'string') return BigInt(value);
    throw new Error('invalid bigint');
});

export const NumberFromString = coerce(number(), string(), (value): number => {
    if (typeof value === 'string') return Number(value);
    throw new Error('invalid number');
});

// Digits only: `BigInt` reads hex and binary quietly, and takes an empty string for zero.
export const DigitString = refine(string(), 'digits', isDigits);

// The RPC sends a u64 as a string in some fields and as a JSON number in others.
export const BigIntFromUnsignedInteger = coerce(bigint(), union([DigitString, min(integer(), 0)]), value =>
    BigInt(value),
);
