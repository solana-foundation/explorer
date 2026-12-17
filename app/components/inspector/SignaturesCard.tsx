import { Address } from '@components/common/Address';
import { Signature } from '@components/common/Signature';
import { isEd25519Signature, type TypedSignature, typedSignatureToBase58 } from '@explorer/parsers/transaction';
import { invariant } from '@shared/lib/invariant';
import {
    getBase58Encoder,
    getPublicKeyFromAddress,
    isSolanaError,
    signatureBytes,
    SOLANA_ERROR__KEYS__INVALID_SIGNATURE_BYTE_LENGTH,
    verifySignature,
} from '@solana/kit';
import type { PublicKey, VersionedMessage } from '@solana/web3.js';
import React from 'react';

import { Badge } from '@/app/components/shared/ui/badge';
import { toKitAddress } from '@/app/shared/lib/web3js-compat';
import { GridTableCard, type GridTableColumn } from '@/app/shared/ui/grid-table';

const BASE58_ENCODER = getBase58Encoder();

type SignatureRow = {
    index: number;
    pending: boolean;
    signature: string | undefined;
    signer: PublicKey;
    verified: boolean | undefined;
};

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
                <div>{renderValidity(row.signature, row.verified, row.pending)}</div>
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

async function verifySignatures(
    signatures: readonly (TypedSignature | undefined)[],
    message: VersionedMessage,
    rawMessage: Uint8Array,
): Promise<(boolean | undefined)[]> {
    return await Promise.all(
        signatures.map(async (typedSignature, index) => {
            const signer = message.staticAccountKeys.at(index);
            if (!typedSignature || !isEd25519Signature(typedSignature) || !signer) return undefined;
            try {
                const publicKey = await getPublicKeyFromAddress(toKitAddress(signer));
                const rawSignature = signatureBytes(new Uint8Array(BASE58_ENCODER.encode(typedSignature.signature)));
                return await verifySignature(publicKey, rawSignature, rawMessage);
            } catch (error) {
                return isSolanaError(error, SOLANA_ERROR__KEYS__INVALID_SIGNATURE_BYTE_LENGTH) ? false : undefined;
            }
        }),
    );
}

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
    const [verification, setVerification] = React.useState<{
        message: VersionedMessage;
        rawMessage: Uint8Array;
        results: (boolean | undefined)[];
        signatures: readonly (TypedSignature | undefined)[];
    }>();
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

    React.useEffect(() => {
        let cancelled = false;
        verifySignatures(signatures, message, rawMessage).then(results => {
            if (!cancelled) setVerification({ message, rawMessage, results, signatures });
        });
        return () => {
            cancelled = true;
        };
    }, [signatures, message, rawMessage]);

    const verificationResults =
        verification &&
        verification.signatures === signatures &&
        verification.message === message &&
        verification.rawMessage === rawMessage
            ? verification.results
            : undefined;

    const rows: SignatureRow[] = signatureStrings.map((signature, index) => {
        const signer = message.staticAccountKeys.at(index);
        invariant(signer, `signer index ${index} out of range`);
        return {
            index,
            pending: verificationResults === undefined,
            signature,
            signer,
            verified: verificationResults?.at(index),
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

function renderValidity(
    signature: string | undefined,
    verified: boolean | undefined,
    pending: boolean,
): React.ReactNode {
    if (!signature) return 'N/A';
    if (pending) return undefined;
    if (verified === undefined) return 'N/A';
    return verified ? (
        <Badge ui="dashkit" variant="success" className="mr-[3px]">
            Valid
        </Badge>
    ) : (
        <Badge ui="dashkit" variant="warning" className="mr-[3px]">
            Invalid
        </Badge>
    );
}
