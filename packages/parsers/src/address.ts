import { type Address, isAddress } from '@solana/kit';
import { define, type Struct } from 'superstruct';

export const AddressFromString: Struct<Address, null> = /*#__PURE__*/ define<Address>('AddressFromString', value =>
    typeof value === 'string' && isAddress(value) ? true : 'Expected a base58-encoded Solana address',
);
