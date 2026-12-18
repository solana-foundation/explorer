import { Address } from '@components/common/Address';
import { Signature } from '@components/common/Signature';
import { type SignatureScheme, SignatureSchemeBadge } from '@entities/signature-scheme';
import {
    type TypedSignatureVerificationState,
    useTypedSignatureVerifications,
} from '@entities/transaction-data/client';
import {
    isV2MessageBytes,
    SIGNATURE_SCHEME,
    type TypedSignature,
    typedSignatureToBase58,
} from '@explorer/parsers/transaction';
import { invariant } from '@shared/lib/invariant';
import type { PublicKey, VersionedMessage } from '@solana/web3.js';
import React from 'react';

import { Badge } from '@/app/components/shared/ui/badge';
import { GridTableCard, type GridTableColumn } from '@/app/shared/ui/grid-table';

type SignatureRow = {
    index: number;
    scheme: SignatureScheme | undefined;
    signature: string | undefined;
    signer: PublicKey;
    verification: TypedSignatureVerificationState | undefined;
};

type ReadyVerification = Extract<TypedSignatureVerificationState, { status: 'ready' }>;

const COLUMNS: ReadonlyArray<GridTableColumn<SignatureRow>> = [
    {
        cellClassName: 'text-outer-space-300',
        header: '#',
        render: row => row.index + 1,
    },
    {
        header: 'Signature',
        render: row => (
            <div className="flex flex-col gap-1">
                <div>{row.signature ? <Signature signature={row.signature} /> : 'Missing Signature'}</div>
                <div className="flex flex-wrap items-center gap-1">
                    <div data-testid="signature-validity">{renderValidity(row)}</div>
                    {row.scheme && <SignatureSchemeBadge scheme={row.scheme} />}
                </div>
            </div>
        ),
    },
    {
        header: 'Signer',
        render: row => (
            <div className="flex flex-col gap-1">
                <Address pubkey={row.signer} link />
                {row.index === 0 && (
                    <div>
                        <Badge ui="dashkit" variant="info" className="mr-[3px]">
                            Fee Payer
                        </Badge>
                    </div>
                )}
            </div>
        ),
    },
];

export function TransactionSignatures({
    signatures,
    message,
    rawMessage,
}: {
    signatures: readonly (TypedSignature | undefined)[];
    message: VersionedMessage;
    /** The message bytes the signatures sign. A v2 message keeps byte 0x82. */
    rawMessage: Uint8Array;
}) {
    const verifications = useTypedSignatureVerifications({ message, signatures, signedMessage: rawMessage });
    // Signature truncates the middle, and every ML-DSA-44 entry of one signer starts with the same bump and public key,
    // so a row shows the signature alone.
    const signatureStrings = React.useMemo(
        () =>
            signatures.map(
                typedSignature =>
                    typedSignature && typedSignatureToBase58(typedSignature, { mlDsa44SignatureOnly: true }),
            ),
        [signatures],
    );

    // The inspector stores legacy, v0 and v1 signatures as Ed25519 entries, but only a v2 signer chooses its scheme.
    const isV2Message = isV2MessageBytes(rawMessage);
    const rows: SignatureRow[] = signatureStrings.map((signature, index) => {
        const signer = message.staticAccountKeys.at(index);
        invariant(signer, `signer index ${index} out of range`);
        return {
            index,
            scheme: isV2Message ? signatures.at(index)?.scheme : undefined,
            signature,
            signer,
            verification: verifications.at(index),
        };
    });

    return (
        <GridTableCard
            title="Signatures"
            ariaLabel="Signatures"
            gridTemplate="grid-cols-[auto_1fr_1fr]"
            columns={COLUMNS}
            rows={rows}
            getRowKey={row => row.index}
            empty="No signatures found"
            mobile="stack"
        />
    );
}

function renderValidity({ scheme, verification }: SignatureRow): React.ReactNode {
    if (!verification) return 'N/A';
    switch (verification.status) {
        case 'loading':
            // An ML-DSA-44 row can wait for the verifier chunk to load, so it says so.
            return scheme === SIGNATURE_SCHEME.mlDsa44 ? (
                <span className="text-outer-space-300">Verifying</span>
            ) : undefined;
        case 'failed':
            return (
                <span className="text-outer-space-300">ML-DSA verifier failed to load. Reload the page to retry.</span>
            );
        case 'unavailable':
            return 'N/A';
        case 'ready':
            return renderVerificationResult(verification.result);
    }
}

function renderVerificationResult(result: ReadyVerification['result']): React.ReactNode {
    switch (result) {
        case 'valid':
            return (
                <Badge ui="dashkit" variant="success" className="mr-[3px]">
                    Valid
                </Badge>
            );
        case 'invalid-signature':
            return <InvalidBadge />;
        case 'signer-address-mismatch':
            return (
                <>
                    <InvalidBadge />
                    <span className="text-outer-space-300">Public key and bump do not derive the signer address</span>
                </>
            );
    }
}

function InvalidBadge() {
    return (
        <Badge ui="dashkit" variant="warning" className="mr-[3px]">
            Invalid
        </Badge>
    );
}
