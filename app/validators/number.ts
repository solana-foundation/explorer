import { bigint, coerce, number, refine, string } from 'superstruct';

export const BigIntFromString = coerce(bigint(), string(), (value): bigint => {
    if (typeof value === 'string') return BigInt(value);
    throw new Error('invalid bigint');
});

export const NumberFromString = coerce(number(), string(), (value): number => {
    if (typeof value === 'string') return Number(value);
    throw new Error('invalid number');
});

const DECIMAL_DIGITS = '0123456789';

// Digits only: `BigInt` reads hex and binary quietly, and takes an empty string for zero.
export const DigitString = refine(string(), 'digits', value => {
    return value.length > 0 && [...value].every(character => DECIMAL_DIGITS.includes(character));
});
