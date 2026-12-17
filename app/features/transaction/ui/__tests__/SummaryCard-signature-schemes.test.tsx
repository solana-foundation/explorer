import { gen } from '@__fixtures__/gen';
import { SIGNATURE_SCHEME, type TypedSignature } from '@explorer/parsers/transaction';
import { signature } from '@solana/kit';
import { mockRawTransactionDetails } from '@storybook-config/__fixtures__/transactions';
import { screen } from '@testing-library/react';

import { byLabelText } from '../__fixtures__/by-label-text';
import { renderSummaryCard } from '../__fixtures__/render-summary-card';
import { MOCK_PARSED_V1_TX, MOCK_PARSED_V2_TX, MOCK_RAW_V1_TX, MOCK_RAW_V2_TX } from '../__fixtures__/transaction';

vi.mock('next/navigation', () => import('@/app/__tests__/next-navigation'));

const ED25519: TypedSignature = { scheme: SIGNATURE_SCHEME.ed25519, signature: signature(gen.signature()) };
const ML_DSA_44: TypedSignature = {
    bump: 254,
    mlDsaPublicKey: new Uint8Array(1312),
    scheme: SIGNATURE_SCHEME.mlDsa44,
    signature: new Uint8Array(2420),
};

function v2WithSignatures(signatures: (TypedSignature | undefined)[]) {
    const raw = MOCK_RAW_V2_TX.data?.raw;
    assert.ok(raw);
    return mockRawTransactionDetails({ raw: { ...raw, parsedTransaction: { ...raw.parsedTransaction, signatures } } });
}

const SCHEME_LABEL = (text: string) => text === 'Ed25519' || text === 'ML-DSA-44';

describe('SummaryCard signature schemes row', () => {
    it.each([
        [
            'each distinct scheme of a v2 transaction once, in signer order',
            [ED25519, ML_DSA_44, ED25519],
            ['Ed25519', 'ML-DSA-44'],
        ],
        ['a single badge for a v2 transaction signed with one scheme', [ML_DSA_44, undefined], ['ML-DSA-44']],
    ])('should render %s', async (_, signatures, expected) => {
        renderSummaryCard({ parsed: MOCK_PARSED_V2_TX, raw: v2WithSignatures(signatures) });

        expect(await screen.findByText(byLabelText('Signature schemes'))).toBeInTheDocument();
        expect(screen.getAllByText(SCHEME_LABEL).map(badge => badge.textContent)).toEqual(expected);
    });

    it('should render no signature schemes row for a v1 transaction', async () => {
        renderSummaryCard({ parsed: MOCK_PARSED_V1_TX, raw: MOCK_RAW_V1_TX });

        expect(await screen.findByText(byLabelText('Transaction Version'))).toBeInTheDocument();
        expect(screen.queryByText(byLabelText('Signature schemes'))).not.toBeInTheDocument();
    });
});
