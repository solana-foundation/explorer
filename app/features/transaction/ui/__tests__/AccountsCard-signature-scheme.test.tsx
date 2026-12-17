import { gen } from '@__fixtures__/gen';
import type { TransactionWithMeta } from '@entities/transaction-data';
import { SIGNATURE_SCHEME } from '@explorer/parsers/transaction';
import { signature } from '@solana/kit';
import { mockParsedTransactionDetails, mockRawTransactionDetails } from '@storybook-config/__fixtures__/transactions';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import {
    DEFAULT_SIGNATURE,
    MOCK_PARSED_TX,
    MOCK_RAW_TX,
    MOCK_RAW_V2_TX,
    MOCK_STATUS,
} from '../__fixtures__/transaction';
import { withTransactionProviders } from '../__fixtures__/withTransactionProviders';
import { AccountsCard } from '../AccountsCard';

vi.mock('next/navigation');

const BASE = MOCK_PARSED_TX.data?.transactionWithMeta;
const RAW = MOCK_RAW_V2_TX.data?.raw;
assert.ok(BASE);
assert.ok(RAW);

// The fee payer signs with Ed25519 and the second account with ML-DSA-44, so a pairing off by one or swapped shows.
const [FEE_PAYER_KEY, SECOND_KEY, ...REST_KEYS] = BASE.transaction.message.accountKeys;
assert.isDefined(FEE_PAYER_KEY);
assert.isDefined(SECOND_KEY);

const PARSED = mockParsedTransactionDetails({
    transactionWithMeta: {
        ...BASE,
        transaction: {
            ...BASE.transaction,
            message: {
                ...BASE.transaction.message,
                accountKeys: [FEE_PAYER_KEY, { ...SECOND_KEY, signer: true }, ...REST_KEYS],
            },
        },
    } as TransactionWithMeta,
});

const RAW_DETAILS = mockRawTransactionDetails({
    raw: {
        ...RAW,
        parsedTransaction: {
            ...RAW.parsedTransaction,
            signatures: [
                { scheme: SIGNATURE_SCHEME.ed25519, signature: signature(gen.signature()) },
                {
                    bump: 254,
                    mlDsaPublicKey: new Uint8Array(1312).fill(7),
                    scheme: SIGNATURE_SCHEME.mlDsa44,
                    signature: new Uint8Array(2420).fill(8),
                },
            ],
        },
    },
});

const LEGACY_RAW = MOCK_RAW_TX.data?.raw;
assert.ok(LEGACY_RAW);

// The fixture's legacy bytes are unsigned, so give the fee payer a real Ed25519 signature to badge.
const LEGACY_RAW_DETAILS = mockRawTransactionDetails({
    raw: {
        ...LEGACY_RAW,
        parsedTransaction: {
            ...LEGACY_RAW.parsedTransaction,
            signatures: [{ scheme: SIGNATURE_SCHEME.ed25519, signature: signature(gen.signature()) }],
        },
    },
});

function renderCard(rawDetails = RAW_DETAILS) {
    const Wrapper = withTransactionProviders(
        { [DEFAULT_SIGNATURE]: PARSED },
        { [DEFAULT_SIGNATURE]: MOCK_STATUS },
        { [DEFAULT_SIGNATURE]: rawDetails },
    );
    render(
        <Wrapper>
            <AccountsCard signature={DEFAULT_SIGNATURE} />
        </Wrapper>,
    );
}

describe('transaction::AccountsCard signature scheme', () => {
    it('should pair each signer with the typed signature at its own index', async () => {
        renderCard();

        const badges = await screen.findAllByText(text => text === 'Ed25519' || text === 'ML-DSA-44');
        expect(badges.map(badge => badge.textContent)).toEqual(['Ed25519', 'ML-DSA-44']);
    });

    it('should show no scheme badge on the signer of a legacy transaction', async () => {
        renderCard(LEGACY_RAW_DETAILS);

        expect(await screen.findAllByRole('button', { name: 'Expand account details' })).not.toHaveLength(0);
        expect(screen.queryByText('Ed25519')).not.toBeInTheDocument();
    });

    it('should show the ML-DSA-44 facts of the second signer when its row expands', async () => {
        renderCard();

        const expand = (await screen.findAllByRole('button', { name: 'Expand account details' }))[1];
        assert.isDefined(expand);
        await userEvent.click(expand);

        expect(screen.getByText('Bump')).toBeInTheDocument();
        expect(screen.getByText('254')).toBeInTheDocument();
        expect(screen.getByText('Signature Scheme')).toBeInTheDocument();
        expect(
            screen.getByText('435a04f4eebae13d5f684ac705cb77009866b9fc0e4ddac53ad9f4677a450363'),
        ).toBeInTheDocument();
        expect(screen.getByText('2,420 bytes')).toBeInTheDocument();
    });
});
