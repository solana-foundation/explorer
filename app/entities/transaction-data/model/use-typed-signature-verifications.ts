import 'client-only';

import type { TypedSignature } from '@explorer/parsers/transaction';
import type { VersionedMessage } from '@solana/web3.js';
import { useEffect, useState } from 'react';

import { Logger } from '@/app/shared/lib/logger';
import { toKitAddress } from '@/app/shared/lib/web3js-compat';

import { MlDsa44LoadError } from '../lib/load-ml-dsa-44';
import { type TypedSignatureVerification, verifyTypedSignature } from '../lib/verify-typed-signature';

export type TypedSignatureVerificationState =
    | { status: 'loading' }
    /** The ML-DSA-44 verifier chunk failed to load. A page reload can fix it. */
    | { status: 'failed' }
    /** No answer for this signature, and no retry changes that. */
    | { status: 'unavailable' }
    | { result: Exclude<TypedSignatureVerification, 'unverifiable'>; status: 'ready' };

type VerificationInputs = {
    message: VersionedMessage;
    signatures: readonly (TypedSignature | undefined)[];
    /** The message bytes the signatures sign. A v2 message keeps byte 0x82. */
    signedMessage: Uint8Array;
};

type VerificationStates = VerificationInputs & { byIndex: ReadonlyMap<number, TypedSignatureVerificationState> };

const LOADING: TypedSignatureVerificationState = { status: 'loading' };
const FAILED: TypedSignatureVerificationState = { status: 'failed' };
const UNAVAILABLE: TypedSignatureVerificationState = { status: 'unavailable' };

/**
 * One state per signature, checked against the signer at the same index of `message.staticAccountKeys`.
 * Undefined for a missing signature.
 * Each state updates as its result arrives, so Ed25519 signatures do not wait for the ML-DSA-44 verifier chunk.
 */
export function useTypedSignatureVerifications({
    message,
    signatures,
    signedMessage,
}: VerificationInputs): readonly (TypedSignatureVerificationState | undefined)[] {
    const [states, setStates] = useState<VerificationStates>();

    useEffect(() => {
        let cancelled = false;
        const effectInputs = { message, signatures, signedMessage };
        signatures.forEach((signature, index) => {
            const signer = message.staticAccountKeys.at(index);
            if (!signature || !signer) return;
            verifyTypedSignatureState({ signature, signedMessage, signerAddress: toKitAddress(signer) }).then(state => {
                if (cancelled) return;
                setStates(current => withSignatureState({ current, index, inputs: effectInputs, state }));
            });
        });
        return () => {
            cancelled = true;
        };
    }, [message, signatures, signedMessage]);

    // Until the first result for new inputs, React state still holds the states of the old inputs.
    const byIndex = states && isSameInputs(states, { message, signatures, signedMessage }) ? states.byIndex : undefined;
    return signatures.map((signature, index) => signature && (byIndex?.get(index) ?? LOADING));
}

async function verifyTypedSignatureState(
    request: Parameters<typeof verifyTypedSignature>[0],
): Promise<TypedSignatureVerificationState> {
    try {
        const result = await verifyTypedSignature(request);
        return result === 'unverifiable' ? UNAVAILABLE : { result, status: 'ready' };
    } catch (error) {
        if (error instanceof MlDsa44LoadError) return FAILED;
        Logger.error(new Error('Could not verify a typed signature', { cause: error }));
        return UNAVAILABLE;
    }
}

function withSignatureState({
    current,
    index,
    inputs,
    state,
}: {
    current: VerificationStates | undefined;
    index: number;
    inputs: VerificationInputs;
    state: TypedSignatureVerificationState;
}): VerificationStates {
    const byIndex = new Map(current && isSameInputs(current, inputs) ? current.byIndex : undefined);
    byIndex.set(index, state);
    return { ...inputs, byIndex };
}

function isSameInputs(states: VerificationInputs, inputs: VerificationInputs): boolean {
    return (
        states.message === inputs.message &&
        states.signatures === inputs.signatures &&
        states.signedMessage === inputs.signedMessage
    );
}
