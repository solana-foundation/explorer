import { gen } from '@__fixtures__/gen';
import {
    type Address,
    type AddressesByLookupTableAddress,
    appendTransactionMessageInstruction,
    appendTransactionMessageInstructions,
    blockhash,
    compileTransaction,
    compileTransactionMessage,
    compressTransactionMessageUsingAddressLookupTables,
    createTransactionMessage,
    getCompiledTransactionMessageEncoder,
    getTransactionEncoder,
    type Instruction,
    pipe,
    setTransactionMessageFeePayer,
    setTransactionMessageLifetimeUsingBlockhash,
    type TransactionVersion,
} from '@solana/kit';

const LIFETIME = { blockhash: blockhash(gen.blockhash()), lastValidBlockHeight: 100n };

function createV0TransactionMessage(feePayer: Address, instructions: Instruction | readonly Instruction[]) {
    return pipe(
        createTransactionMessage({ version: 0 }),
        m => setTransactionMessageFeePayer(feePayer, m),
        m => setTransactionMessageLifetimeUsingBlockhash(LIFETIME, m),
        m => appendTransactionMessageInstructions([instructions].flat(), m),
    );
}

export function compileV0TransactionMessage(feePayer: Address, instruction: Instruction) {
    return compileTransactionMessage(createV0TransactionMessage(feePayer, instruction));
}

/** Wire bytes of an unsigned transaction, with a zero-filled signature slot for every signer of the message. */
export function createUnsignedTransactionBytes({
    version,
    feePayer,
    instruction,
}: {
    version: TransactionVersion;
    feePayer: Address;
    instruction: Instruction;
}): Uint8Array {
    const message = pipe(
        createTransactionMessage({ version }),
        m => setTransactionMessageFeePayer(feePayer, m),
        m => setTransactionMessageLifetimeUsingBlockhash(LIFETIME, m),
        m => appendTransactionMessageInstruction(instruction, m),
    );
    return new Uint8Array(getTransactionEncoder().encode(compileTransaction(message)));
}

export function createV0MessageBytes({
    feePayer,
    instructions,
    lookupTables = {},
}: {
    feePayer: Address;
    instructions: Instruction | readonly Instruction[];
    lookupTables?: AddressesByLookupTableAddress;
}): Uint8Array {
    const message = compressTransactionMessageUsingAddressLookupTables(
        createV0TransactionMessage(feePayer, instructions),
        lookupTables,
    );
    return new Uint8Array(getCompiledTransactionMessageEncoder().encode(compileTransactionMessage(message)));
}
