import { invariant } from '@shared/lib/invariant';
import { getOwn } from '@shared/lib/object';
import { getBase58Decoder, getBase58Encoder, isSignature, type Signature } from '@solana/kit';
import {
    type ParsedInstruction,
    type ParsedTransaction,
    type PartiallyDecodedInstruction,
    type Transaction,
    TransactionInstruction,
} from '@solana/web3.js';
import type { Cluster } from '@utils/cluster';
import { SerumMarketRegistry } from '@utils/serumMarketRegistry';

import { LOADER_IDS, PROGRAM_INFO_BY_ID, SPECIAL_IDS, SYSVAR_IDS } from './programs';

const BASE58_ENCODER = getBase58Encoder();
const BASE58_DECODER = getBase58Decoder();

/**
 * Non-throwing signature check.
 * Added because @solana/kit {@link isSignature} throws on a string with
 * a character outside the base58 alphabet.
 */
export function isSignatureValid(value: string): value is Signature {
    try {
        return isSignature(value);
    } catch {
        return false;
    }
}

export type TokenLabelInfo = {
    name?: string | undefined;
    symbol?: string | undefined;
};

export function getProgramName(address: string, cluster: Cluster): string {
    const label = programLabel(address, cluster);
    if (label) return label;
    return `Unknown Program (${address})`;
}

export function programLabel(address: string, cluster: Cluster): string | undefined {
    const programInfo = getOwn(PROGRAM_INFO_BY_ID, address);
    if (programInfo && programInfo.deployments.includes(cluster)) {
        return programInfo.name;
    }

    return getOwn(LOADER_IDS, address);
}

export function programLabelOrIdlName({
    address,
    cluster,
    idlName,
}: {
    address: string;
    cluster: Cluster;
    idlName: string | undefined;
}): string | undefined {
    return programLabel(address, cluster) ?? idlName;
}

function tokenLabel_(tokenInfo?: TokenLabelInfo): string | undefined {
    if (!tokenInfo || !tokenInfo.name || !tokenInfo.symbol) return;
    if (tokenInfo.name === tokenInfo.symbol) {
        return tokenInfo.name;
    }
    return `${tokenInfo.symbol} - ${tokenInfo.name}`;
}

export function addressLabel(address: string, cluster: Cluster, tokenInfo?: TokenLabelInfo): string | undefined {
    return (
        programLabel(address, cluster) ||
        getOwn(SYSVAR_IDS, address) ||
        getOwn(SPECIAL_IDS, address) ||
        tokenLabel_(tokenInfo) ||
        SerumMarketRegistry.get(address, cluster)
    );
}

export function displayAddress(address: string, cluster: Cluster, tokenInfo?: TokenLabelInfo): string {
    return addressLabel(address, cluster, tokenInfo) || address;
}

export function intoTransactionInstruction(
    tx: ParsedTransaction,
    instruction: ParsedInstruction | PartiallyDecodedInstruction,
): TransactionInstruction | undefined {
    const message = tx.message;
    if ('parsed' in instruction) return;

    const keys = [];
    for (const account of instruction.accounts) {
        const accountKey = message.accountKeys.find(({ pubkey }) => pubkey.equals(account));
        if (!accountKey) return;
        keys.push({
            isSigner: accountKey.signer,
            isWritable: accountKey.writable,
            pubkey: accountKey.pubkey,
        });
    }

    return new TransactionInstruction({
        data: Buffer.from(BASE58_ENCODER.encode(instruction.data)),
        keys: keys,
        programId: instruction.programId,
    });
}

export function intoParsedTransaction(tx: Transaction): ParsedTransaction {
    const message = tx.compileMessage();
    return {
        message: {
            accountKeys: message.accountKeys.map((key, index) => ({
                pubkey: key,
                signer: tx.signatures.some(({ publicKey }) => publicKey.equals(key)),
                writable: message.isAccountWritable(index),
            })),
            instructions: message.instructions.map(ix => {
                const programId = message.accountKeys[ix.programIdIndex];
                invariant(programId, `compiled instruction references missing program id ${ix.programIdIndex}`);
                return {
                    accounts: ix.accounts.map(index => {
                        const key = message.accountKeys.at(index);
                        invariant(key, `compiled instruction references missing account key ${index}`);
                        return key;
                    }),
                    data: ix.data,
                    programId,
                };
            }),
            recentBlockhash: message.recentBlockhash,
        },
        signatures: tx.signatures.map(value => BASE58_DECODER.decode(value.signature as Uint8Array)),
    };
}
