import { Address } from '@components/common/Address';
import { BalanceDeltaText } from '@components/common/BalanceDelta';
import { toUiDelta } from '@entities/token-amount';
import type { NamedInstruction } from '@entities/transaction-data';
import { PublicKey } from '@solana/web3.js';
import getInstructionCardScrollAnchorId from '@utils/get-instruction-card-scroll-anchor-id';
import { BigNumber } from 'bignumber.js';
import React from 'react';

import { getAmountMultiplier, useScaledUiAmountMultiplier } from '@/app/providers/accounts/tokens';

import type { BalanceChange, FailureCause, OutcomeSummary } from '../lib/outcome-summary';

type ShownOutcome = Exclude<OutcomeSummary, { kind: 'unknown' }>;

export function OutcomeValue({ outcome, feePayer }: { outcome: ShownOutcome; feePayer: PublicKey | undefined }) {
    return (
        <span className="min-w-0 leading-7">
            {outcome.kind === 'failed' && (
                <span className="text-destructive">
                    <FailedSentence cause={outcome.cause} />
                </span>
            )}
            {outcome.kind === 'balance-change' && (
                <>
                    <BalanceChangeSentence
                        subject={feePayer?.equals(outcome.subject) ? undefined : outcome.subject}
                        paid={outcome.paid}
                        received={outcome.received}
                    />
                    {outcome.instructions.length > 0 && '. '}
                    <InstructionList instructions={outcome.instructions} />
                </>
            )}
            {outcome.kind === 'calls' && (
                <>
                    Called <InstructionList instructions={outcome.instructions} />
                </>
            )}
        </span>
    );
}

function FailedSentence({ cause }: { cause: FailureCause }) {
    if (cause.kind === 'transaction-error') {
        return (
            <>
                Failed: {cause.name}
                {cause.account?.kind === 'address' && (
                    <>
                        {' '}
                        <InlineAddress pubkey={cause.account.address} />
                    </>
                )}
                {cause.account?.kind === 'index' && `, account #${cause.account.index + 1}`}
            </>
        );
    }

    return (
        <>
            Failed at <a href={`#${getInstructionCardScrollAnchorId([cause.index + 1])}`}>#{cause.index + 1}</a>
            {cause.instruction && (
                <>
                    , <InstructionName instruction={cause.instruction} />
                </>
            )}
            : {getFailureText(cause)}
        </>
    );
}

function getFailureText(cause: Exclude<FailureCause, { kind: 'transaction-error' }>): string {
    switch (cause.kind) {
        case 'builtin-instruction-error':
            return cause.message;
        case 'program-error-named':
            return cause.message === undefined ? cause.name : `${cause.name}. ${cause.message}`;
        case 'program-error-code':
            return `custom error ${cause.code}`;
    }
}

function BalanceChangeSentence({
    subject,
    paid,
    received,
}: {
    subject: PublicKey | undefined;
    paid: BalanceChange[];
    received: BalanceChange[];
}) {
    const paidWord = subject ? 'paid' : 'Paid';
    const receivedWord = subject || paid.length > 0 ? 'received' : 'Received';

    return (
        <>
            {subject && (
                <>
                    <InlineAddress pubkey={subject} />{' '}
                </>
            )}
            {paid.length > 0 && (
                <>
                    {paidWord} <Amounts changes={paid} />
                </>
            )}
            {paid.length > 0 && received.length > 0 && ', '}
            {received.length > 0 && (
                <>
                    {receivedWord} <Amounts changes={received} />
                </>
            )}
        </>
    );
}

function Amounts({ changes }: { changes: BalanceChange[] }) {
    return changes.map((change, index) => (
        <React.Fragment key={change.kind === 'sol' ? 'sol' : change.mint}>
            {index > 0 && ', '}
            {change.kind === 'sol' ? (
                <span className="font-mono">
                    <BalanceDeltaText delta={new BigNumber(change.delta.toString())} isSol />
                </span>
            ) : (
                <TokenAmount change={change} />
            )}
        </React.Fragment>
    ));
}

function TokenAmount({ change }: { change: Extract<BalanceChange, { kind: 'token' }> }) {
    const multiplier = getAmountMultiplier(useScaledUiAmountMultiplier(change.mint));
    const delta = change.balances.reduce(
        (sum, amounts) => sum.plus(toUiDelta({ ...amounts, decimals: change.decimals, multiplier })),
        new BigNumber(0),
    );

    return (
        <>
            <span className="font-mono">
                <BalanceDeltaText delta={delta} />
            </span>{' '}
            <InlineAddress pubkey={new PublicKey(change.mint)} fetchTokenLabelInfo />
        </>
    );
}

const LISTED_INSTRUCTION_COUNT = 3;

function InstructionList({ instructions }: { instructions: NamedInstruction[] }) {
    const otherCount = instructions.length - LISTED_INSTRUCTION_COUNT;

    return (
        <>
            {instructions.slice(0, LISTED_INSTRUCTION_COUNT).map((instruction, index) => (
                // Index key: one transaction can hold the same instruction twice.
                <React.Fragment key={index}>
                    {index > 0 && ', '}
                    <InstructionName instruction={instruction} />
                </React.Fragment>
            ))}
            {otherCount > 0 && ` and ${otherCount} more`}
        </>
    );
}

function InstructionName({ instruction: { name, programId, programName } }: { instruction: NamedInstruction }) {
    return (
        <>
            {programName ?? <InlineAddress pubkey={programId} />}
            {name !== undefined && `: ${name}`}
        </>
    );
}

// `Address` renders a full-width block, which breaks the sentence without this wrapper.
function InlineAddress({ pubkey, fetchTokenLabelInfo }: { pubkey: PublicKey; fetchTokenLabelInfo?: boolean }) {
    return (
        <span className="inline-block max-w-full align-bottom">
            <Address pubkey={pubkey} link fetchTokenLabelInfo={fetchTokenLabelInfo} />
        </span>
    );
}
