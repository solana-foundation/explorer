import { DEFAULT_SIGNATURE as validSignature } from '@__fixtures__/gen';
import { V2_TRANSACTION_ID } from '@entities/transaction-data/__fixtures__/wire-transactions';
import { createReceipt, ReceiptError } from '@features/receipt/server';
import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GET } from '../route';

vi.mock('next/og', () => ({
    ImageResponse: vi.fn(function () {
        return new Response('mock-image-response', {
            headers: {
                'Content-Type': 'image/png',
            },
            status: 200,
        });
    }),
}));

vi.mock('@features/receipt/server', async () => {
    const [{ parseCompositeSignature }, { ReceiptError }] = await Promise.all([
        vi.importActual<typeof import('@features/receipt/model/composite-signature')>(
            '@features/receipt/model/composite-signature',
        ),
        vi.importActual<typeof import('@features/receipt/api/errors')>('@features/receipt/api/errors'),
    ]);
    return {
        BaseReceiptImage: vi.fn(() => null),
        ReceiptError,
        createReceipt: vi.fn(),
        isReceiptEnabled: true,
        parseCompositeSignature,
    };
});

describe('GET /og/receipt/[signature]', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        vi.spyOn(console, 'error').mockImplementation(() => {});
    });

    it('should generate image successfully with signature', async () => {
        vi.mocked(createReceipt).mockResolvedValue({ kind: 'unavailable', reason: 'no-transfers' });
        const url = new URL(`http://localhost:3000/og/receipt/${validSignature}`);
        const request = new NextRequest(url.toString());

        const response = await GET(request, { params: Promise.resolve({ signature: validSignature }) });

        expect(response.status).toBe(200);
        expect(response.headers.get('Content-Type')).toBe('image/png');
        expect(createReceipt).toHaveBeenCalledWith(validSignature, undefined);
    });

    it('should accept a v2 transaction ID', async () => {
        vi.mocked(createReceipt).mockResolvedValue({ kind: 'unavailable', reason: 'no-transfers' });
        const request = new NextRequest(`http://localhost:3000/og/receipt/${V2_TRANSACTION_ID}`);

        const response = await GET(request, { params: Promise.resolve({ signature: V2_TRANSACTION_ID }) });

        expect(response.status).toBe(200);
        expect(createReceipt).toHaveBeenCalledWith(V2_TRANSACTION_ID, undefined);
    });

    it('should return 400 when signature is invalid and not call createReceipt', async () => {
        const request = new NextRequest('http://localhost:3000/og/receipt/not-base58!!!');

        const response = await GET(request, { params: Promise.resolve({ signature: 'not-base58!!!' }) });

        expect(response.status).toBe(400);
        expect(await response.text()).toBe('Invalid transaction signature');
        expect(createReceipt).not.toHaveBeenCalled();
    });

    it('should return 400 for a signature with a character outside the base58 alphabet', async () => {
        const { GET } = await import('../route');
        const { createReceipt } = await import('@features/receipt/server');
        const signature = '5xJkP9v71VQpwSxvySDX5hzjZ8vSbnsNJs3EaUSSm9hiaA2c98KlmNQxRtsFgh7Lp';
        const request = new NextRequest(`http://localhost:3000/og/receipt/${signature}`);

        const response = await GET(request, { params: Promise.resolve({ signature }) });

        expect(response.status).toBe(400);
        expect(await response.text()).toBe('Invalid transaction signature');
        expect(createReceipt).not.toHaveBeenCalled();
    });

    it('should return 404 when transaction or cluster not found', async () => {
        vi.mocked(createReceipt).mockRejectedValue(new ReceiptError('Transaction not found', { status: 404 }));

        const url = new URL(`http://localhost:3000/og/receipt/${validSignature}`);
        const request = new NextRequest(url.toString());

        const response = await GET(request, { params: Promise.resolve({ signature: validSignature }) });

        expect(response.status).toBe(404);
        const text = await response.text();
        expect(text).toBe('Receipt not found');
    });

    it('should return 502 when fetch transaction fails', async () => {
        vi.mocked(createReceipt).mockRejectedValue(new ReceiptError('Failed to fetch transaction', { status: 502 }));

        const request = new NextRequest(`http://localhost:3000/og/receipt/${validSignature}`);

        const response = await GET(request, { params: Promise.resolve({ signature: validSignature }) });

        expect(response.status).toBe(502);
        const text = await response.text();
        expect(text).toBe('Failed to process request');
    });

    it('should return 500 for unknown errors', async () => {
        vi.mocked(createReceipt).mockRejectedValue(new Error('Something broke'));

        const request = new NextRequest(`http://localhost:3000/og/receipt/${validSignature}`);

        const response = await GET(request, { params: Promise.resolve({ signature: validSignature }) });

        expect(response.status).toBe(500);
        const text = await response.text();
        expect(text).toBe('Failed to process request');
    });
});
