import { decodeWireTransaction, isMlDsa44Signature, toV1MessageBytes } from '@explorer/parsers/transaction';
import { generateKeyPair, getAddressFromPublicKey, getBase58Decoder, signature, signBytes } from '@solana/kit';
import { SYSTEM_PROGRAM_ADDRESS } from '@solana-program/system';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
    EDGENET_EMPTY_CONTEXT_ML_DSA_44_TRANSACTION,
    EDGENET_ML_DSA_44_TRANSACTION,
} from '../../__fixtures__/ml-dsa-44';
import { createV2MessageBytes } from '../../__fixtures__/wire-transactions';
import { loadMlDsa44, MlDsa44LoadError } from '../load-ml-dsa-44';
import { verifyTypedSignature } from '../verify-typed-signature';

vi.mock('../load-ml-dsa-44', async importOriginal => {
    const actual = await importOriginal<typeof import('../load-ml-dsa-44')>();
    return { ...actual, loadMlDsa44: vi.fn(actual.loadMlDsa44) };
});

async function signWithEd25519(message: Uint8Array) {
    const keyPair = await generateKeyPair();
    const signatureBytes = await signBytes(keyPair.privateKey, message);
    return {
        signature: { scheme: 'ed25519', signature: signature(getBase58Decoder().decode(signatureBytes)) } as const,
        signerAddress: await getAddressFromPublicKey(keyPair.publicKey),
    };
}

function decodeEdgenetMlDsa44Signer(transactionBytes: Uint8Array = EDGENET_ML_DSA_44_TRANSACTION) {
    const { compiledMessage, messageBytes, signatures } = decodeWireTransaction(transactionBytes);
    const [mlDsaSignature] = signatures;
    const [signerAddress] = compiledMessage.staticAccounts;
    if (!mlDsaSignature || !isMlDsa44Signature(mlDsaSignature) || !signerAddress) {
        throw new Error('The edgenet fixture must have one ML-DSA-44 signer');
    }
    return { messageBytes, mlDsaSignature, signerAddress };
}

describe('verifyTypedSignature', () => {
    const v2Message = createV2MessageBytes();

    beforeEach(() => {
        vi.mocked(loadMlDsa44).mockClear();
    });

    it('should return valid for an Ed25519 signature over the message', async () => {
        const { signature, signerAddress } = await signWithEd25519(v2Message);

        await expect(verifyTypedSignature({ signature, signedMessage: v2Message, signerAddress })).resolves.toBe(
            'valid',
        );
    });

    it('should return invalid-signature for an Ed25519 signature over other bytes', async () => {
        const { signature, signerAddress } = await signWithEd25519(v2Message);

        await expect(
            verifyTypedSignature({ signature, signedMessage: toV1MessageBytes(v2Message), signerAddress }),
        ).resolves.toBe('invalid-signature');
    });

    it('should return valid for the ML-DSA-44 signer of an edgenet v2 transaction', async () => {
        const { messageBytes, mlDsaSignature, signerAddress } = decodeEdgenetMlDsa44Signer();

        await expect(
            verifyTypedSignature({ signature: mlDsaSignature, signedMessage: messageBytes, signerAddress }),
        ).resolves.toBe('valid');
    });

    it('should return invalid-signature for an ML-DSA-44 signature with an empty signing context', async () => {
        const { messageBytes, mlDsaSignature, signerAddress } = decodeEdgenetMlDsa44Signer(
            EDGENET_EMPTY_CONTEXT_ML_DSA_44_TRANSACTION,
        );

        await expect(
            verifyTypedSignature({ signature: mlDsaSignature, signedMessage: messageBytes, signerAddress }),
        ).resolves.toBe('invalid-signature');
    });

    it('should return signer-address-mismatch when the entry derives another address', async () => {
        const { messageBytes, mlDsaSignature } = decodeEdgenetMlDsa44Signer();

        await expect(
            verifyTypedSignature({
                signature: mlDsaSignature,
                signedMessage: messageBytes,
                signerAddress: SYSTEM_PROGRAM_ADDRESS,
            }),
        ).resolves.toBe('signer-address-mismatch');
    });

    it('should return invalid-signature for an ML-DSA-44 signature over the 0x81 copy of the message', async () => {
        const { messageBytes, mlDsaSignature, signerAddress } = decodeEdgenetMlDsa44Signer();

        await expect(
            verifyTypedSignature({
                signature: mlDsaSignature,
                signedMessage: toV1MessageBytes(messageBytes),
                signerAddress,
            }),
        ).resolves.toBe('invalid-signature');
    });

    it('should not load the verifier when the signer address does not match', async () => {
        const { messageBytes, mlDsaSignature } = decodeEdgenetMlDsa44Signer();

        await verifyTypedSignature({
            signature: mlDsaSignature,
            signedMessage: messageBytes,
            signerAddress: SYSTEM_PROGRAM_ADDRESS,
        });

        expect(loadMlDsa44).not.toHaveBeenCalled();
    });

    it('should reject with MlDsa44LoadError when the verifier fails to load', async () => {
        vi.mocked(loadMlDsa44).mockRejectedValueOnce(new MlDsa44LoadError({ cause: new Error('chunk failed') }));
        const { messageBytes, mlDsaSignature, signerAddress } = decodeEdgenetMlDsa44Signer();

        await expect(
            verifyTypedSignature({ signature: mlDsaSignature, signedMessage: messageBytes, signerAddress }),
        ).rejects.toBeInstanceOf(MlDsa44LoadError);
    });
});
