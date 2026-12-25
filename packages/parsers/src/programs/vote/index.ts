import { type Address, address } from '@solana/kit';

// No @solana-program/vote client is published, so the vote decoder owns the address.
export const VOTE_PROGRAM_ADDRESS: Address = address('Vote111111111111111111111111111111111111111');
