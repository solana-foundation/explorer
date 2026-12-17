import { EDGENET_MIXED_V2_TRANSACTION } from '@entities/transaction-data/__fixtures__/ml-dsa-44';
import { isMlDsa44Signature, SIGNATURE_SCHEME, type TypedSignature } from '@explorer/parsers/transaction';
import type { Signature } from '@solana/kit';
import { PublicKey } from '@solana/web3.js';
import { mockVersionedMessage } from '@storybook-config/__fixtures__/messages';
import { withCluster } from '@storybook-config/decorators';
import type { Meta, StoryObj } from '@storybook-config/types';

import { decodeInspectorInput } from '../inspector-data';
import { TransactionSignatures } from '../SignaturesCard';

const SIGNER_2 = new PublicKey('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA');
const BOGUS_SIGNATURE: TypedSignature = {
    scheme: SIGNATURE_SCHEME.ed25519,
    signature: '5VERv8NMvzbJMEkV8xnrLkEaWRtSz9CosKDYjCJjBRnbJLgp8uirBgmQpjKhoR4tjF3ZpRzrFmBV6UjKdiSZkQUW' as Signature,
};

const baseMessage = mockVersionedMessage({
    header: {
        numReadonlySignedAccounts: 0,
        numReadonlyUnsignedAccounts: 0,
        numRequiredSignatures: 2,
    },
    staticAccountKeys: [PublicKey.default, SIGNER_2],
});

const rawMessage = new Uint8Array(64);

const mixedV2 = decodeInspectorInput(EDGENET_MIXED_V2_TRANSACTION);
const [ed25519Entry, mlDsa44Entry] = mixedV2.signatures ?? [];
if (!mlDsa44Entry || !isMlDsa44Signature(mlDsa44Entry)) throw new Error('The fixture must have an ML-DSA-44 signer');

const meta = {
    component: TransactionSignatures,
    decorators: [withCluster],
    tags: ['autodocs', 'test'],
    title: 'Components/Inspector/SignaturesCard',
} satisfies Meta<typeof TransactionSignatures>;

export default meta;
type Story = StoryObj<typeof meta>;

// Bogus signatures fail verification → Invalid badges.
export const Invalid: Story = {
    args: {
        message: baseMessage,
        rawMessage,
        signatures: [BOGUS_SIGNATURE, BOGUS_SIGNATURE],
    },
};

export const MissingSignatures: Story = {
    args: {
        message: baseMessage,
        rawMessage,
        signatures: [undefined, undefined],
    },
};

// Edgenet transaction with an Ed25519 signer and an ML-DSA-44 signer: both rows verify.
export const MlDsa44Signers: Story = {
    args: {
        message: mixedV2.message,
        rawMessage: mixedV2.rawMessage,
        signatures: [ed25519Entry, mlDsa44Entry],
    },
};

// The ML-DSA-44 public key with another bump derives another address, so the row is Invalid.
export const MlDsa44SignerAddressMismatch: Story = {
    args: {
        message: mixedV2.message,
        rawMessage: mixedV2.rawMessage,
        signatures: [ed25519Entry, { ...mlDsa44Entry, bump: mlDsa44Entry.bump - 1 }],
    },
};
