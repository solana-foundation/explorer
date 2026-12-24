import { isSignature, type Signature } from '@solana/kit';
import { define, type Struct } from 'superstruct';

export const SignatureFromString: Struct<Signature, null> = /*#__PURE__*/ define<Signature>(
    'SignatureFromString',
    value => (typeof value === 'string' && isBase58Signature(value) ? true : 'Expected a base58-encoded signature'),
);

/** kit's `isSignature` throws for a character outside the base58 alphabet. */
export function isBase58Signature(value: string): value is Signature {
    try {
        return isSignature(value);
    } catch {
        return false;
    }
}
