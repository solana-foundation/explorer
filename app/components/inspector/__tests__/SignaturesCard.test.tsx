import { makeInstruction } from '@__fixtures__/instruction';
import { EDGENET_MIXED_V2_TRANSACTION } from '@entities/transaction-data/__fixtures__/ml-dsa-44';
import { compileV0Message } from '@entities/transaction-data/__fixtures__/wire-transactions';
import { SIGNATURE_SCHEME, type TypedSignature } from '@explorer/parsers/transaction';
import {
    generateKeyPairSigner,
    getBase58Decoder,
    type ReadonlyUint8Array,
    type Signature,
    signBytes,
} from '@solana/kit';
import { PublicKey } from '@solana/web3.js';
import { render, screen, within } from '@testing-library/react';
import { assert, describe, expect, it, vi } from 'vitest';

import { decodeInspectorInput } from '../inspector-data';
import { TransactionSignatures } from '../SignaturesCard';

vi.mock('@components/common/Address', () => import('@/app/__tests__/address-stub'));
vi.mock('@components/common/Signature', () => ({
    Signature: ({ signature }: { signature: string }) => <span>{signature}</span>,
}));

const base58Decoder = getBase58Decoder();
const { address: signerAddress, keyPair } = await generateKeyPairSigner();
const signerPublicKey = new PublicKey(signerAddress);

const message = compileV0Message(signerPublicKey, makeInstruction({ data: [1], programId: PublicKey.default }));
const rawMessage = message.serialize();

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

    it('should verify the Ed25519 row of a v2 transaction over its 0x82 bytes and show N/A for the ML-DSA-44 row', async () => {
        const {
            message: v2Message,
            rawMessage: v2RawMessage,
            signatures,
        } = decodeInspectorInput(EDGENET_MIXED_V2_TRANSACTION);
        assert.isDefined(signatures);

        render(<TransactionSignatures signatures={signatures} message={v2Message} rawMessage={v2RawMessage} />);

        await screen.findAllByText('Valid');
        const [table] = screen.getAllByRole('table');
        assert.isDefined(table);
        expect(within(table).getByText('Valid')).toBeInTheDocument();
        expect(within(table).getByText('N/A')).toBeInTheDocument();
    });
});
