// @vitest-environment jsdom

import { toV1MessageBytes } from '@explorer/parsers/transaction';
import { VersionedMessage } from '@solana/web3.js';
import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { Logger } from '@/app/shared/lib/logger';
import { parseTransactionBytes } from '@/app/shared/lib/parse-transaction-bytes';

import { EDGENET_MIXED_V2_TRANSACTION } from '../../__fixtures__/ml-dsa-44';
import { loadMlDsa44, MlDsa44LoadError } from '../../lib/load-ml-dsa-44';
import { useTypedSignatureVerifications } from '../use-typed-signature-verifications';

vi.mock('../../lib/load-ml-dsa-44', async importOriginal => {
    const actual = await importOriginal<typeof import('../../lib/load-ml-dsa-44')>();
    return { ...actual, loadMlDsa44: vi.fn(actual.loadMlDsa44) };
});

const { messageBytes, signatures = [] } = parseTransactionBytes(EDGENET_MIXED_V2_TRANSACTION);
const inputs = {
    message: VersionedMessage.deserialize(toV1MessageBytes(messageBytes)),
    signatures,
    signedMessage: messageBytes,
};
const VALID = { result: 'valid', status: 'ready' };

describe('useTypedSignatureVerifications', () => {
    it('should verify the Ed25519 signature while the ML-DSA-44 verifier loads', async () => {
        vi.mocked(loadMlDsa44).mockReturnValueOnce(new Promise(() => {}));

        const { result } = renderHook(() => useTypedSignatureVerifications(inputs));

        await waitFor(() => expect(result.current).toEqual([VALID, { status: 'loading' }]));
    });

    it('should return failed for the ML-DSA-44 signature when the verifier chunk fails to load', async () => {
        vi.mocked(loadMlDsa44).mockRejectedValueOnce(new MlDsa44LoadError({ cause: new Error('chunk failed') }));

        const { result } = renderHook(() => useTypedSignatureVerifications(inputs));

        await waitFor(() => expect(result.current).toEqual([VALID, { status: 'failed' }]));
    });

    it('should return unavailable and log an error other than a chunk load error', async () => {
        const loggerError = vi.spyOn(Logger, 'error').mockImplementation(() => {});
        const unexpected = new Error('unexpected');
        vi.mocked(loadMlDsa44).mockRejectedValueOnce(unexpected);

        const { result } = renderHook(() => useTypedSignatureVerifications(inputs));

        await waitFor(() => expect(result.current).toEqual([VALID, { status: 'unavailable' }]));
        expect(loggerError).toHaveBeenCalledWith(expect.objectContaining({ cause: unexpected }));
        loggerError.mockRestore();
    });

    it('should return undefined for a missing signature', async () => {
        const withMissingSignature = { ...inputs, signatures: [signatures[0], undefined] };

        const { result } = renderHook(() => useTypedSignatureVerifications(withMissingSignature));

        await waitFor(() => expect(result.current).toEqual([VALID, undefined]));
    });

    it('should drop the states of the old signatures after a rerender with new ones', async () => {
        const { result, rerender } = renderHook(props => useTypedSignatureVerifications(props), {
            initialProps: inputs,
        });
        await waitFor(() => expect(result.current).toEqual([VALID, VALID]));

        rerender({ ...inputs, signatures: [undefined, signatures[1]] });

        expect(result.current).toEqual([undefined, { status: 'loading' }]);
    });

    it('should keep the states of new signatures when a verification of the old ones settles later', async () => {
        let settleOldVerifier: (verifier: Awaited<ReturnType<typeof loadMlDsa44>>) => void = () => {};
        vi.mocked(loadMlDsa44).mockReturnValueOnce(
            new Promise(resolve => {
                settleOldVerifier = resolve;
            }),
        );
        const { result, rerender } = renderHook(props => useTypedSignatureVerifications(props), {
            initialProps: inputs,
        });
        rerender({ ...inputs, signatures: [signatures[0], undefined] });
        await waitFor(() => expect(result.current).toEqual([VALID, undefined]));

        await act(async () => {
            settleOldVerifier(() => true);
            await new Promise(resolve => setTimeout(resolve, 0));
        });

        expect(result.current).toEqual([VALID, undefined]);
    });
});
