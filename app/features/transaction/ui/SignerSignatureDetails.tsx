import { signatureSchemeLabel, toSignatureSchemeFacts } from '@entities/signature-scheme';
import { SIGNATURE_SCHEME, type TypedSignature } from '@explorer/parsers/transaction';
import { ChevronRight } from 'react-feather';

import { toHex } from '@/app/shared/lib/bytes';

import { DetailRow, FlatContext } from './AccountExpandedLayout';

const VALUE_CLASSES = 'break-all font-mono';

/** The SIMD-0759 facts an ML-DSA-44 signer carries in its typed signature. Renders nothing for Ed25519. */
export function SignerSignatureDetails({ typedSignature }: { typedSignature: TypedSignature }) {
    const facts = toSignatureSchemeFacts(typedSignature);
    if (facts.scheme !== SIGNATURE_SCHEME.mlDsa44) return undefined;

    return (
        <FlatContext.Provider value>
            <div className="flex flex-col gap-1.5 pt-1">
                <DetailRow label="Bump">{facts.bump}</DetailRow>
                <DetailRow label="Signature Scheme">{signatureSchemeLabel(facts.scheme)}</DetailRow>
                <DetailRow label="Public Key SHA-256">
                    <span className={VALUE_CLASSES}>{facts.publicKeySha256}</span>
                </DetailRow>
                <DetailRow label="Public Key">
                    {/* TODO(HOO-3218): show the key through RawDataField (copy, download, hex/base64) once it accepts keys over its 1024-byte inline limit. */}
                    <details className="min-w-0 [&[open]_svg]:rotate-90">
                        <summary className="flex cursor-pointer list-none items-center gap-1 text-outer-space-300 hover:text-white [&::-webkit-details-marker]:hidden">
                            <ChevronRight size={14} aria-hidden className="shrink-0 transition-transform" />
                            {facts.publicKey.length.toLocaleString('en-US')} bytes
                        </summary>
                        <span className={VALUE_CLASSES}>{toHex(facts.publicKey)}</span>
                    </details>
                </DetailRow>
                <DetailRow label="Signature Size">{facts.signatureByteLength.toLocaleString('en-US')} bytes</DetailRow>
            </div>
        </FlatContext.Provider>
    );
}
