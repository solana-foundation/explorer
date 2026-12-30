// Fails the build if this module (which reads key-bearing RPC env) is ever imported into a client bundle.
import 'server-only';

import type { EntityInspectorConfig, InspectTransaction } from '@explorer/entity-inspector';
import { isParsedInstruction } from '@explorer/parsers';
import { getBase58Encoder } from '@solana/kit';
import { PublicKey, TransactionInstruction } from '@solana/web3.js';

import { Logger } from '@/app/shared/lib/logger';
import { instructionParserDispatcher } from '@/app/tx/instruction-parser-dispatcher';
import { Cluster, serverClusterUrl } from '@/app/utils/cluster';

let inspectTransactionPromise: Promise<InspectTransaction> | undefined;

/** Reads through the server RPC, not through the RPC of `/mcp`. Lazy, so a disabled route never loads the inspector. */
export function getTransactionInspector(): Promise<InspectTransaction> {
    if (!inspectTransactionPromise) {
        inspectTransactionPromise = import('@explorer/entity-inspector')
            .then(({ createTransactionInspector }) =>
                createTransactionInspector({
                    decodeInstructionFallback,
                    logger: inspectorLogger,
                    rpcEndpoints: resolveServerRpcEndpoints(),
                }),
            )
            .catch(error => {
                inspectTransactionPromise = undefined;
                throw error;
            });
    }
    return inspectTransactionPromise;
}

export const decodeInstructionFallback: NonNullable<
    EntityInspectorConfig['decodeInstructionFallback']
> = instruction => {
    const dispatched = instructionParserDispatcher.fromTransactionInstruction(
        new TransactionInstruction({
            data: Buffer.from(getBase58Encoder().encode(instruction.data)),
            keys: instruction.accounts.map(account => ({
                isSigner: account.signer,
                isWritable: account.writable,
                pubkey: new PublicKey(account.address),
            })),
            programId: new PublicKey(instruction.programId),
        }),
    );
    if (!isParsedInstruction(dispatched)) {
        return undefined;
    }
    // Parser info carries PublicKey/BN/bigint values; the wire format needs their JSON forms
    // (JSON.stringify throws on bigint — kit-based parsers like lighthouse decode u64s as bigint).
    return {
        info: JSON.parse(JSON.stringify(dispatched.parsed.info, bigIntReplacer)),
        program: dispatched.program,
        type: dispatched.parsed.type,
    };
};

function bigIntReplacer(_key: string, value: unknown): unknown {
    if (typeof value === 'bigint') {
        return value <= Number.MAX_SAFE_INTEGER && value >= Number.MIN_SAFE_INTEGER ? Number(value) : String(value);
    }
    return value;
}

export const inspectorLogger: NonNullable<EntityInspectorConfig['logger']> = {
    debug: (message, context) => Logger.debug(message, context),
    // Wrap in Error: Logger.error replaces a bare string with a sentinel, losing the message in Sentry.
    error: (message, context) => Logger.error(new Error(message), context),
    info: (message, context) => Logger.info(message, context),
    warn: (message, context) => Logger.warn(message, context),
};

// Resolved at handler init (cold start), not module scope, so key-bearing URLs come from runtime env, never a build artifact.
// Every supported cluster gets an entry whether or not it is enabled.
export function resolveServerRpcEndpoints(): EntityInspectorConfig['rpcEndpoints'] {
    return {
        devnet: serverClusterUrl(Cluster.Devnet),
        'mainnet-beta': serverClusterUrl(Cluster.Mainnet),
        testnet: serverClusterUrl(Cluster.Testnet),
    };
}
