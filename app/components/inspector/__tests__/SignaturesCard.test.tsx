import { makeInstruction } from '@__fixtures__/instruction';
import { EDGENET_MIXED_V2_TRANSACTION } from '@entities/transaction-data/__fixtures__/ml-dsa-44';
import { compileV0Message } from '@entities/transaction-data/__fixtures__/wire-transactions';
import { loadMlDsa44, MlDsa44LoadError } from '@entities/transaction-data/lib/load-ml-dsa-44';
import { isMlDsa44Signature, SIGNATURE_SCHEME, type TypedSignature } from '@explorer/parsers/transaction';
import {
    generateKeyPairSigner,
    getBase58Decoder,
    type ReadonlyUint8Array,
    type Signature,
    signBytes,
} from '@solana/kit';
import { PublicKey } from '@solana/web3.js';
import { render, screen, waitFor, within } from '@testing-library/react';
import { assert, describe, expect, it, vi } from 'vitest';

import { decodeInspectorInput } from '../inspector-data';
import { TransactionSignatures } from '../SignaturesCard';

vi.mock('@components/common/Address', () => import('@/app/__tests__/address-stub'));
vi.mock('@entities/transaction-data/lib/load-ml-dsa-44', async importOriginal => {
    const actual = await importOriginal<typeof import('@entities/transaction-data/lib/load-ml-dsa-44')>();
    return { ...actual, loadMlDsa44: vi.fn(actual.loadMlDsa44) };
});
vi.mock('@components/common/Signature', () => ({
    Signature: ({ signature }: { signature: string }) => <span>{signature}</span>,
}));

const base58Decoder = getBase58Decoder();
const { address: signerAddress, keyPair } = await generateKeyPairSigner();
const signerPublicKey = new PublicKey(signerAddress);

const message = compileV0Message(signerPublicKey, makeInstruction({ data: [1], programId: PublicKey.default }));
const rawMessage = message.serialize();

const mixedV2Input = decodeInspectorInput(EDGENET_MIXED_V2_TRANSACTION);
assert.isDefined(mixedV2Input.signatures);
const mixedV2Transaction = { ...mixedV2Input, signatures: mixedV2Input.signatures };

async function signMessage(messageBytes: ReadonlyUint8Array): Promise<TypedSignature> {
    return ed25519Signature(base58Decoder.decode(await signBytes(keyPair.privateKey, messageBytes)));
}

function ed25519Signature(value: string): TypedSignature {
    return { scheme: SIGNATURE_SCHEME.ed25519, signature: value as Signature };
}

describe('TransactionSignatures', () => {
    it('should render a Valid badge on the fee payer row for a signature covering the message', async () => {
        render(
            <TransactionSignatures
                signatures={[await signMessage(rawMessage)]}
                message={message}
                rawMessage={rawMessage}
            />,
        );

        // GridTable's `mobile="stack"` renders the desktop grid and the mobile stack in the DOM at once,
        // so each value appears twice; scope the assertions to the first (desktop) table.
        await screen.findAllByText('Valid');
        const [table] = screen.getAllByRole('table');
        assert.isDefined(table);
        expect(within(table).getByText('Valid')).toBeInTheDocument();
        expect(within(table).getByText('Fee Payer')).toBeInTheDocument();
    });

    it.each([
        { name: 'a signature covering different bytes', signature: () => signMessage(new Uint8Array(32)) },
        { name: 'a malformed signature', signature: async () => ed25519Signature('abc') },
    ])('should render an Invalid badge for $name', async ({ signature }) => {
        render(<TransactionSignatures signatures={[await signature()]} message={message} rawMessage={rawMessage} />);

        await screen.findAllByText('Invalid');
        const [table] = screen.getAllByRole('table');
        assert.isDefined(table);
        expect(within(table).getByText('Invalid')).toBeInTheDocument();
    });

    it('should render N/A for a missing signature', async () => {
        render(<TransactionSignatures signatures={[undefined]} message={message} rawMessage={rawMessage} />);

        await screen.findAllByText('Missing Signature');
        const [table] = screen.getAllByRole('table');
        assert.isDefined(table);
        expect(within(table).getByText('Missing Signature')).toBeInTheDocument();
        expect(within(table).getByText('N/A')).toBeInTheDocument();
    });

    it('should render no scheme badge for the signer of a v0 transaction', async () => {
        render(
            <TransactionSignatures
                signatures={[await signMessage(rawMessage)]}
                message={message}
                rawMessage={rawMessage}
            />,
        );

        await waitFor(() => expect(validityTexts()).toEqual(['Valid']));
        expect(within(desktopTable()).queryByText('Ed25519')).not.toBeInTheDocument();
    });

    it('should render a scheme badge and Valid for both signers of an edgenet v2 transaction', async () => {
        renderMixedV2Transaction();

        await waitFor(() => expect(validityTexts()).toEqual(['Valid', 'Valid']));
        expect(within(desktopTable()).getByText('Ed25519')).toBeInTheDocument();
        expect(within(desktopTable()).getByText('ML-DSA-44')).toBeInTheDocument();
    });

    it('should render the ML-DSA-44 signature without the scheme byte, bump and public key of its entry', async () => {
        const mlDsaEntry = mixedV2Transaction.signatures[1];
        assert(mlDsaEntry && isMlDsa44Signature(mlDsaEntry));

        renderMixedV2Transaction();

        expect(within(desktopTable()).getByText(base58Decoder.decode(mlDsaEntry.signature))).toBeInTheDocument();
        await waitFor(() => expect(validityTexts()).toEqual(['Valid', 'Valid']));
    });

    it('should render Invalid and the signer address text for a public key and bump that derive another address', async () => {
        const [ed25519Entry, mlDsa44Entry] = mixedV2Transaction.signatures;
        assert(mlDsa44Entry && isMlDsa44Signature(mlDsa44Entry));

        renderMixedV2Transaction([ed25519Entry, { ...mlDsa44Entry, bump: mlDsa44Entry.bump - 1 }]);

        await waitFor(() =>
            expect(validityTexts()).toEqual(['Valid', 'InvalidPublic key and bump do not derive the signer address']),
        );
    });

    it('should render Valid on the Ed25519 row and Verifying on the ML-DSA-44 row while the verifier loads', async () => {
        vi.mocked(loadMlDsa44).mockReturnValueOnce(new Promise(() => {}));

        renderMixedV2Transaction();

        await waitFor(() => expect(validityTexts()).toEqual(['Valid', 'Verifying']));
    });

    it('should render the verifier failure text when the verifier chunk fails to load', async () => {
        vi.mocked(loadMlDsa44).mockRejectedValueOnce(new MlDsa44LoadError({ cause: new Error('chunk failed') }));

        renderMixedV2Transaction();

        await waitFor(() =>
            expect(validityTexts()).toEqual(['Valid', 'ML-DSA verifier failed to load. Reload the page to retry.']),
        );
    });
});

function renderMixedV2Transaction(signatures = mixedV2Transaction.signatures) {
    render(
        <TransactionSignatures
            signatures={signatures}
            message={mixedV2Transaction.message}
            rawMessage={mixedV2Transaction.rawMessage}
        />,
    );
}

function desktopTable(): HTMLElement {
    const [table] = screen.getAllByRole('table');
    assert.isDefined(table);
    return table;
}

function validityTexts(): (string | null)[] {
    return within(desktopTable())
        .getAllByTestId('signature-validity')
        .map(validity => validity.textContent);
}
