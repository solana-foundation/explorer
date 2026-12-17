import { EDGENET_MIXED_V2_TRANSACTION } from '@entities/transaction-data/__fixtures__/ml-dsa-44';
import { fromMessageBytes, toV1MessageBytes, typedSignatureToBase58 } from '@explorer/parsers/transaction';
import { FetchStatus } from '@providers/cache';
import { useRawTransactionDetails } from '@providers/transactions/raw';
import { TransactionMessage, VersionedMessage } from '@solana/web3.js';
import { screen, waitFor, within } from '@testing-library/react';
import { assert, describe, expect, test, vi } from 'vitest';

import { renderWithProviders } from '@/app/__tests__/card-harness';
import type { RawTransaction } from '@/app/entities/transaction-data';
import { parseTransactionBytes } from '@/app/shared/lib/parse-transaction-bytes';
import { instructionParserDispatcher } from '@/app/tx/instruction-parser-dispatcher';

import { PermalinkView } from '../InspectorPage';

vi.mock('swr', async () => (await import('@/app/__tests__/swr-idle')).idleSwrModule);

vi.mock('@features/decode-instruction-with-idl', async importOriginal => ({
    ...(await importOriginal<typeof import('@features/decode-instruction-with-idl')>()),
    useIdlInstructionDecode: vi.fn(() => undefined),
}));

vi.mock('@providers/transactions/raw', async importOriginal => ({
    ...(await importOriginal<typeof import('@providers/transactions/raw')>()),
    useFetchRawTransaction: vi.fn(() => vi.fn()),
    useRawTransactionDetails: vi.fn(),
}));

vi.mock('next/navigation', () => import('@/app/__tests__/next-navigation'));

const INDEX_KEY = '2T8PcjxtR2PcANFiMuAHL85yPZFDPSRW2mLzQHbJt3Zdpgjym3WwSf2NwR9SwTybfWyFUsqoxxmMSD13BM8itANJ';

describe('PermalinkView signatures', () => {
    test('should verify both signers of a fetched v2 transaction with an Ed25519 and an ML-DSA-44 signer', async () => {
        vi.mocked(useRawTransactionDetails).mockReturnValue({
            data: { raw: mixedV2RawTransaction() },
            status: FetchStatus.Fetched,
        } as unknown as ReturnType<typeof useRawTransactionDetails>);

        renderWithProviders(<PermalinkView signature={INDEX_KEY} reset={vi.fn()} showTokenBalanceChanges={false} />, {
            dispatcher: instructionParserDispatcher,
        });

        await waitFor(() => expect(signatureValidityTexts()).toEqual(['Valid', 'Valid']), { timeout: 5_000 });
    });
});

function mixedV2RawTransaction(): RawTransaction {
    const { messageBytes, signatures = [] } = parseTransactionBytes(EDGENET_MIXED_V2_TRANSACTION);
    const message = VersionedMessage.deserialize(toV1MessageBytes(messageBytes));

    return {
        message,
        messageBytes,
        meta: { postBalances: [], preBalances: [] },
        parsedTransaction: fromMessageBytes(messageBytes, {
            signatures: signatures.map(entry => entry && typedSignatureToBase58(entry)),
        }),
        serializedSize: EDGENET_MIXED_V2_TRANSACTION.length,
        slot: 3455,
        transaction: TransactionMessage.decompile(message),
    };
}

function signatureValidityTexts(): (string | null)[] {
    const [signaturesTable] = screen.getAllByRole('table', { name: 'Signatures' });
    assert.isDefined(signaturesTable);
    return within(signaturesTable)
        .getAllByTestId('signature-validity')
        .map(validity => validity.textContent);
}
