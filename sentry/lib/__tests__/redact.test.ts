import type { Breadcrumb, ErrorEvent, SpanJSON, TransactionEvent } from '@sentry/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CLIENT_REPORT_RPC, CLIENT_REPORT_TAG } from '../../client-report.mjs';
import { createSentryConfig } from '../config.mjs';

const RPC_URL = 'https://rpc.example.com/secret-token';

describe.each(['server', 'edge'] as const)('outgoing requests in the %s reports', runtime => {
    it.each(['http', 'fetch'])(
        'should keep only the origin, the method, and the status of a %s breadcrumb',
        category => {
            const breadcrumb = {
                category,
                data: { 'http.method': 'POST', 'http.query': '?key=secret-token', status_code: 503, url: RPC_URL },
            };

            expect(beforeBreadcrumb(runtime, breadcrumb)).toEqual({
                category,
                data: { 'http.method': 'POST', status_code: 503, url: 'https://rpc.example.com' },
            });
        },
    );

    it('should keep only the origin in a request span', () => {
        const sent = beforeSendSpan(runtime, {
            data: {
                'http.response.status_code': 503,
                'server.address': 'rpc.example.com',
                url: RPC_URL,
                'url.full': `${RPC_URL}?key=secret-token`,
                'url.path': '/secret-token',
                'url.query': '?key=secret-token',
            },
            description: `POST ${RPC_URL}`,
            op: 'http.client',
        });

        expect(sent).toMatchObject({
            data: { 'http.response.status_code': 503, 'server.address': 'rpc.example.com' },
            description: 'POST https://rpc.example.com',
        });
        expect(JSON.stringify(sent)).not.toContain('secret-token');
    });

    // Next.js makes its own span for a fetch, which has no `http.client` op.
    it('should redact a client span without the request op', () => {
        const sent = beforeSendSpan(runtime, { data: { 'otel.kind': 'CLIENT' }, description: `fetch POST ${RPC_URL}` });

        expect(sent.description).toBe('fetch POST https://rpc.example.com');
    });

    it('should leave the span of an incoming request as it is', () => {
        const span = { data: { 'url.path': '/api/supply' }, description: 'GET /api/supply', op: 'http.server' };

        expect(beforeSendSpan(runtime, span)).toMatchObject(span);
    });

    it('should leave any other breadcrumb as it is', () => {
        const breadcrumb = { category: 'rpc', data: { endpoint: 'other' }, message: 'getSupply' };

        expect(beforeBreadcrumb(runtime, breadcrumb)).toBe(breadcrumb);
    });
});

describe('the page address in the browser reports', () => {
    const ORIGIN = 'https://explorer.example';
    const PAGE = `${ORIGIN}/tx/abc?cluster=custom&customUrl=https%3A%2F%2Fnode.example.com%2Fsecret-token`;
    const request = { headers: { Referer: PAGE, 'User-Agent': 'browser' }, url: PAGE };
    const redacted = { headers: { Referer: `${ORIGIN}/tx/abc`, 'User-Agent': 'browser' }, url: `${ORIGIN}/tx/abc` };

    beforeEach(() => {
        vi.stubEnv('NEXT_PUBLIC_SENTRY_CLIENT_ERRORS', 'true');
        vi.stubGlobal('location', new URL(PAGE));
        vi.spyOn(Math, 'random').mockReturnValue(0);
    });

    afterEach(() => {
        vi.restoreAllMocks();
        vi.unstubAllGlobals();
    });

    it('should leave customUrl out of an error', () => {
        const event: ErrorEvent = { request, tags: { [CLIENT_REPORT_TAG]: CLIENT_REPORT_RPC }, type: undefined };

        expect(createSentryConfig('client').beforeSend?.(event, {})).toMatchObject({ request: redacted });
    });

    it('should leave customUrl out of a transaction', () => {
        const event: TransactionEvent = { request, type: 'transaction' };

        expect(createSentryConfig('client').beforeSendTransaction?.(event, {})).toMatchObject({ request: redacted });
    });

    it.each([
        { name: 'the page', shown: `${ORIGIN}/tx/abc`, url: PAGE },
        { name: 'a relative request', shown: '/tx/abc', url: '/tx/abc?customUrl=https%3A%2F%2Fnode.example.com' },
        {
            name: 'an unencoded customUrl',
            shown: '/',
            url: '/?customUrl=https://node.example.com/?a=1&key=secret-token',
        },
        { name: 'another host', shown: 'https://rpc.example.com', url: RPC_URL },
        { name: 'a page without customUrl', shown: `${ORIGIN}/?cluster=devnet`, url: `${ORIGIN}/?cluster=devnet` },
    ])('should show only the public part of the URL of $name in a span', ({ shown, url }) => {
        const sent = beforeSendSpan('client', {
            data: { 'http.method': 'GET', url, 'url.path': '/secret-token' },
            description: `GET ${url}`,
        });

        expect(sent).toMatchObject({ data: { 'http.method': 'GET', url: shown }, description: `GET ${shown}` });
        expect(sent.data).not.toHaveProperty('url.path');
    });
});

type Runtime = 'client' | 'server' | 'edge';

function beforeBreadcrumb(runtime: Runtime, breadcrumb: Breadcrumb) {
    const { beforeBreadcrumb: redact } = createSentryConfig(runtime);
    if (!redact) throw new Error('config is expected to define beforeBreadcrumb');
    return redact(breadcrumb);
}

function beforeSendSpan(runtime: Runtime, span: Partial<SpanJSON> & Pick<SpanJSON, 'data'>): SpanJSON {
    const { beforeSendSpan: redact } = createSentryConfig(runtime);
    if (!redact) throw new Error('config is expected to define beforeSendSpan');
    const full: SpanJSON = { span_id: '1', start_timestamp: 0, trace_id: '1', ...span };
    return (redact as (span: SpanJSON) => SpanJSON)(full);
}
