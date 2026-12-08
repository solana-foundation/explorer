import { afterEach, assert, beforeEach, vi } from 'vitest';

export function stubFetch() {
    const fetchMock = vi.fn();

    beforeEach(() => {
        vi.stubGlobal('fetch', fetchMock);
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        fetchMock.mockReset();
    });

    function respondWith(status: number, body: unknown) {
        fetchMock.mockResolvedValueOnce(Response.json(body, { status }));
    }

    return { fetchMock, respondWith };
}

export function stubRpcFetch() {
    const { fetchMock, respondWith } = stubFetch();

    function requestBody() {
        const call = fetchMock.mock.calls[0];
        assert.isDefined(call);
        return JSON.parse(call[1].body);
    }

    return {
        fetchMock,
        requestBody,
        respondWith: (result: unknown, status = 200) => respondWith(status, { id: 1, jsonrpc: '2.0', result }),
        respondWithError: (error: unknown, status = 200) => respondWith(status, { error, id: 1, jsonrpc: '2.0' }),
    };
}
