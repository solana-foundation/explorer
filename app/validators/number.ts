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

// BigInt accepts hex, binary and the empty string, so this struct accepts digits only.
export const DigitString = refine(string(), 'digits', isDigits);

// The RPC sends a u64 as a string in some fields and as a JSON number in others.
// A number that is not a safe integer may have lost digits, so this struct rejects it.
export const BigIntFromUnsignedInteger = coerce(
    bigint(),
    union([DigitString, refine(min(integer(), 0), 'safe integer', Number.isSafeInteger)]),
    value => BigInt(value),
);
