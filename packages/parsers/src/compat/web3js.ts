// Bridges between @solana/web3.js v1 types and @solana/kit types.
// The explorer receives transaction data as web3.js v1 objects but
// @solana-program/* parsers expect kit-shaped instructions.

import { type AccountMeta, AccountRole, type Address, address, isSignerRole, isWritableRole } from '@solana/kit';
import { PublicKey, TransactionInstruction } from '@solana/web3.js';

import type { KitInstruction } from '../kit-instruction.js';

export function toKitInstruction(ix: TransactionInstruction): KitInstruction {
    return {
        accounts: ix.keys.map(
            (key): AccountMeta => ({
                address: address(key.pubkey.toBase58()),
                role: toAccountRole(key.isSigner, key.isWritable),
            }),
        ),
        data: ix.data,
        programAddress: address(ix.programId.toBase58()),
    };
}

export function toLegacyInstruction({ accounts, data, programAddress }: KitInstruction): TransactionInstruction {
    return new TransactionInstruction({
        // web3.js reads the data as a Buffer
        data: Buffer.from(data),
        keys: accounts.map(account => ({
            isSigner: isSignerRole(account.role),
            isWritable: isWritableRole(account.role),
            pubkey: toLegacyPublicKey(account.address),
        })),
        programId: toLegacyPublicKey(programAddress),
    });
}

export function toAccountRole(isSigner: boolean, isWritable: boolean): AccountRole {
    if (isSigner) return isWritable ? AccountRole.WRITABLE_SIGNER : AccountRole.READONLY_SIGNER;
    return isWritable ? AccountRole.WRITABLE : AccountRole.READONLY;
}

export function toLegacyPublicKey(addr: Address): PublicKey {
    return new PublicKey(addr);
}

export function toKitAddress(pubkey: PublicKey): Address {
    return address(pubkey.toBase58());
}
