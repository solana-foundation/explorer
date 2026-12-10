import { BpfUpgradeableLoaderDetailsCard } from '@components/instruction/bpf-upgradeable-loader/BpfUpgradeableLoaderDetailsCard';
import { TokenDetailsCard } from '@components/instruction/token/TokenDetailsCard';
import { getTokenIxValidator } from '@components/instruction/token/types';
import {
    type InstructionNode,
    LoadingDetailsCard,
    NameOnlyDetailsCard,
    parsedInstructionOf,
    type RawInstructionNode,
    rawSourceOf,
    toInstructionNode,
    toRawInstructionNode,
    UnknownDetailsCard,
    useInstructionSurface,
} from '@entities/instruction-card';
import { type InstructionFetchResult, InstructionIntentProvider } from '@entities/instruction-intent';
import {
    type DispatchResult,
    type InstructionParser,
    isParsedBy,
    isParsedInstruction,
    type ParsedInstructionInfo,
    type ParserProgramLabel,
    useInstructionParser,
} from '@entities/instruction-parser';
import type { STAKE_PROGRAM_LABEL, VOTE_PROGRAM_LABEL } from '@explorer/parsers';
import { toKitInstruction } from '@explorer/parsers/compat';
import { systemInstructionParser } from '@explorer/parsers/programs/system';
import { AddressLookupTableDetailsCard } from '@features/decode-instruction-address-lookup-table';
import { AssociatedTokenDetailsCard } from '@features/decode-instruction-associated-token';
import { BpfLoaderDetailsCard } from '@features/decode-instruction-bpf-loader';
import { ComputeBudgetDetailsCard } from '@features/decode-instruction-compute-budget';
import { Ed25519DetailsCard } from '@features/decode-instruction-ed25519';
import { LighthouseDetailsCard } from '@features/decode-instruction-lighthouse';
import { MemoDetailsCard } from '@features/decode-instruction-memo';
import { isProgramMetadataInstruction } from '@features/decode-instruction-pmp/detection';
import { SolanaAttestationDetailsCard } from '@features/decode-instruction-sas';
import { SystemDetailsCard } from '@features/decode-instruction-system';
import { IdlInstructionCard, useIdlInstructionDecode } from '@features/decode-instruction-with-idl';
import { ZkElGamalProofDetailsCard } from '@features/decode-instruction-zk-elgamal-proof';
import { PythDetailsCard } from '@features/instruction-program-pyth';
import { SerumDetailsCard } from '@features/instruction-program-serum';
import { MetaplexTokenMetadataDetailsCard } from '@features/mpl-token-metadata';
import { isStakeInstruction, RawStakeDetailsCard, StakeDetailsCard } from '@features/stake';
import {
    isRpcParsedBatchInstruction,
    isTokenBatchInstruction,
    RpcParsedTokenBatchCard,
    TokenBatchCard,
} from '@features/token-batch';
import { VoteDetailsCard } from '@features/vote';
import { getOwn } from '@shared/lib/object';
import type { ParsedInstruction } from '@solana/web3.js';
import React from 'react';
import { ErrorBoundary } from 'react-error-boundary';

import { Logger } from '@/app/shared/lib/logger';

// The PMP card carries the generated client plus pako/yaml/smol-toml (~35 kB gzip), which only a transaction that
// actually touches the program needs. `isProgramMetadataInstruction` comes from the light `/detection` entry so
// the branch below can stay static. `React.lazy` rather than `next/dynamic`, because the fallback needs the node
// to draw the card's frame, and the `loading` option of `next/dynamic` receives the loading state, not the card props.
const PmpDetailsCard = React.lazy(() =>
    import('@features/decode-instruction-pmp').then(mod => ({ default: mod.PmpDetailsCard })),
);

export function InstructionNodeCard({ node }: { node: InstructionNode }) {
    const { signature } = useInstructionSurface();
    return (
        <InstructionIntentScope node={node}>
            <ErrorBoundary
                resetKeys={[node]}
                fallback={<UnknownDetailsCard node={node} />}
                onError={error =>
                    Logger.error(error, {
                        sentry: 'always',
                        sentryExtras: {
                            childIndex: node.childIndex,
                            index: node.index,
                            programId: node.programId.toBase58(),
                            signature,
                        },
                    })
                }
            >
                <ProgramCard node={node} />
            </ErrorBoundary>
        </InstructionIntentScope>
    );
}

function InstructionIntentScope({ node, children }: { node: InstructionNode; children: React.ReactNode }) {
    const { rawInstructions } = useInstructionSurface();
    const rawSource = rawSourceOf(node, rawInstructions);
    const parsedIx = parsedInstructionOf(node, rawSource);
    const ixFetchResult = React.useMemo<InstructionFetchResult>(
        () =>
            parsedIx
                ? { instruction: toKitInstruction(parsedIx), status: 'success' }
                : { status: rawSource.kind === 'fetchable' ? 'loading' : 'failed' },
        [parsedIx, rawSource.kind],
    );

    return (
        <InstructionIntentProvider programId={node.programId.toBase58()} ixFetchResult={ixFetchResult}>
            {children}
        </InstructionIntentProvider>
    );
}

function ProgramCard({ node }: { node: InstructionNode }) {
    const dispatcher = useInstructionParser();
    const { instructionData } = useInstructionSurface();
    const { ix } = node;
    const rawNode = 'parsed' in ix ? undefined : toRawInstructionNode({ ...node, ix });
    const dispatched = React.useMemo(
        () =>
            'parsed' in node.ix
                ? dispatcher.fromParsedInstruction(node.ix)
                : dispatcher.fromTransactionInstruction(node.ix),
        [dispatcher, node.ix],
    );
    const idlDecode = useIdlInstructionDecode({ programId: node.programId.toBase58(), raw: rawNode?.raw });
    if (idlDecode?.kind === 'pending') {
        return <LoadingDetailsCard node={node} />;
    }
    if (rawNode && idlDecode?.source === 'custom') {
        return <IdlInstructionCard node={rawNode} decoded={idlDecode} />;
    }
    const fallback =
        rawNode && idlDecode ? (
            <IdlInstructionCard node={rawNode} decoded={idlDecode} />
        ) : (
            <UnknownDetailsCard node={node} />
        );

    // PMP content instructions decode without an IDL, so the PMP card must come before the on-chain IDL card.
    if (rawNode && isProgramMetadataInstruction(rawNode.raw)) {
        return (
            <React.Suspense fallback={<LoadingDetailsCard node={rawNode} />}>
                <PmpDetailsCard node={rawNode} fallback={fallback} />
            </React.Suspense>
        );
    }
    if (rawNode && isStakeInstruction(rawNode.raw)) {
        return <RawStakeDetailsCard node={rawNode} fallback={fallback} />;
    }
    const card = dispatched && programRoute(dispatched)?.({ dispatched, instructionData, node, rawNode });
    return card ?? fallback;
}

type ProgramRoute = (route: {
    node: InstructionNode;
    dispatched: DispatchResult;
    rawNode: RawInstructionNode | undefined;
    instructionData: (index: number) => Uint8Array | undefined;
}) => React.ReactElement | undefined;

type CardProgramLabel = ParserProgramLabel | typeof STAKE_PROGRAM_LABEL | typeof VOTE_PROGRAM_LABEL;

/** A route that returns `undefined` renders the fallback: the IDL card when an IDL decodes the bytes, else Unknown. */
const PROGRAM_CARDS: Readonly<Record<string, ProgramRoute | undefined>> = {
    'address-lookup-table': decoded(AddressLookupTableDetailsCard),
    'bpf-loader': decoded(BpfLoaderDetailsCard),
    'bpf-upgradeable-loader': decoded(BpfUpgradeableLoaderDetailsCard),
    'compute-budget': ({ node, dispatched, rawNode }) =>
        rawNode && <ComputeBudgetDetailsCard node={node} parsed={parsedOf(dispatched)} />,
    ed25519: ({ dispatched, rawNode, instructionData }) =>
        rawNode && <Ed25519DetailsCard node={rawNode} parsed={parsedOf(dispatched)} siblingData={instructionData} />,
    lighthouse: ({ dispatched, rawNode }) =>
        rawNode && isParsedInstruction(dispatched) ? (
            <LighthouseDetailsCard node={rawNode} parsed={dispatched.parsed} />
        ) : undefined,
    mango: nameOnly(),
    'mpl-token-metadata': ({ node, dispatched, rawNode }) =>
        rawNode && <MetaplexTokenMetadataDetailsCard node={node} parsed={parsedOf(dispatched)} />,
    pyth: ({ node, dispatched, rawNode }) => rawNode && <PythDetailsCard node={node} parsed={parsedOf(dispatched)} />,
    serum: ({ node, dispatched, rawNode }) => rawNode && <SerumDetailsCard node={node} parsed={parsedOf(dispatched)} />,
    'solana-attestation-service': ({ dispatched, rawNode }) =>
        rawNode && <SolanaAttestationDetailsCard node={rawNode} parsed={parsedOf(dispatched)} />,
    'spl-associated-token-account': decoded(AssociatedTokenDetailsCard),
    'spl-memo': decoded(MemoDetailsCard),
    'spl-token': tokenCard,
    'spl-token-2022': tokenCard,
    stake: decoded(StakeDetailsCard),
    system: parsedBy([systemInstructionParser], SystemDetailsCard),
    'token-swap': nameOnly('Token Swap'),
    vote: decoded(VoteDetailsCard),
    wormhole: nameOnly('Wormhole'),
    'zk-elgamal-proof': ({ node, dispatched, rawNode }) =>
        rawNode && <ZkElGamalProofDetailsCard node={node} parsed={parsedOf(dispatched)} />,
} satisfies Partial<Record<CardProgramLabel, ProgramRoute>>;

// The RPC sets `program`, so a label such as `toString` must not resolve to a member of `Object.prototype`.
function programRoute(dispatched: DispatchResult): ProgramRoute | undefined {
    const label = 'unknown' in dispatched ? dispatched.programLabel : dispatched.program;
    return getOwn(PROGRAM_CARDS, label);
}

function parsedOf(dispatched: DispatchResult): ParsedInstructionInfo | undefined {
    return isParsedInstruction(dispatched) ? dispatched.parsed : undefined;
}

function decoded(Card: React.ComponentType<{ node: InstructionNode; parsed: unknown }>): ProgramRoute {
    return function decodedRoute({ node, dispatched, rawNode }) {
        return isParsedInstruction(dispatched) ? (
            <Card node={dispatchedNode({ dispatched, node, rawNode })} parsed={dispatched.parsed} />
        ) : undefined;
    };
}

/** Renders the card only for output that one of `parsers` produced, so the card takes the slice type unchecked. */
function parsedBy<P extends ParsedInstructionInfo>(
    parsers: readonly InstructionParser<P>[],
    Card: React.ComponentType<{ node: InstructionNode; parsed: P }>,
): ProgramRoute {
    return function parsedByRoute({ node, dispatched, rawNode }) {
        if (isParsedBy(dispatched, parsers)) {
            return <Card node={dispatchedNode({ dispatched, node, rawNode })} parsed={dispatched.parsed} />;
        }
        if (!isParsedInstruction(dispatched)) return undefined;
        // Throws so that the error boundary reports the payload and renders the Unknown card.
        throw unexpectedPayloadError(dispatched);
    };
}

function unexpectedPayloadError(dispatched: ParsedInstruction): Error {
    return new Error(`Unexpected ${dispatched.program} instruction payload: ${dispatched.parsed?.type}`);
}

/** The card node holds the dispatch result to show its parsed payload in the Raw view. */
function dispatchedNode({
    node,
    dispatched,
    rawNode,
}: {
    node: InstructionNode;
    dispatched: ParsedInstruction;
    rawNode: RawInstructionNode | undefined;
}): InstructionNode {
    return toInstructionNode({ ...node, ix: dispatched, raw: rawNode?.raw ?? node.raw });
}

function nameOnly(programName?: string): ProgramRoute {
    return function nameOnlyRoute({ node, dispatched, rawNode }) {
        return (
            rawNode && (
                <NameOnlyDetailsCard
                    node={node}
                    name={isParsedInstruction(dispatched) ? dispatched.parsed.type : undefined}
                    programName={programName}
                />
            )
        );
    };
}

function tokenCard(route: Parameters<ProgramRoute>[0]): React.ReactElement | undefined {
    const { node, dispatched, rawNode } = route;
    if (isParsedInstruction(dispatched) && isRpcParsedBatchInstruction(dispatched.parsed)) {
        return <RpcParsedTokenBatchCard node={node} parsed={dispatched.parsed} />;
    }
    if (rawNode && isTokenBatchInstruction(rawNode.raw)) {
        return <TokenBatchCard node={rawNode} />;
    }
    if (isParsedInstruction(dispatched) && !getTokenIxValidator(dispatched.parsed.type)) {
        throw unexpectedPayloadError(dispatched);
    }
    return decoded(TokenDetailsCard)(route);
}
