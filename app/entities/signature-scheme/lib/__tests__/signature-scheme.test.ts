import { gen } from '@__fixtures__/gen';
import { SIGNATURE_SCHEME } from '@explorer/parsers/transaction';
import { signature } from '@solana/kit';

import { toSignatureSchemeFacts } from '../signature-scheme';

// sha256 of 1312 bytes of 0x07, computed outside the app with `shasum -a 256`.
const PUBLIC_KEY_SHA256 = '435a04f4eebae13d5f684ac705cb77009866b9fc0e4ddac53ad9f4677a450363';

describe('toSignatureSchemeFacts', () => {
    it('should read the bump, the public key hash and the signature size of an ML-DSA-44 signature', () => {
        const publicKey = new Uint8Array(1312).fill(7);

        expect(
            toSignatureSchemeFacts({
                bump: 254,
                mlDsaPublicKey: publicKey,
                scheme: SIGNATURE_SCHEME.mlDsa44,
                signature: new Uint8Array(2420).fill(8),
            }),
        ).toEqual({
            bump: 254,
            publicKey,
            publicKeySha256: PUBLIC_KEY_SHA256,
            scheme: SIGNATURE_SCHEME.mlDsa44,
            signatureByteLength: 2420,
        });
    });

    it('should report only the scheme of an Ed25519 signature', () => {
        expect(
            toSignatureSchemeFacts({ scheme: SIGNATURE_SCHEME.ed25519, signature: signature(gen.signature()) }),
        ).toEqual({ scheme: SIGNATURE_SCHEME.ed25519 });
    });
});
