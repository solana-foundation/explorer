import { SOLANA_ERROR__JSON_RPC__SERVER_ERROR_UNSUPPORTED_TRANSACTION_VERSION, SolanaError } from '@solana/kit';
import { describe, expect, it } from 'vitest';

import { getStackFrames, toLoggedError } from '../logged-error.js';

const HOST = 'key.rpc.address';
const VERSION_CODE = SOLANA_ERROR__JSON_RPC__SERVER_ERROR_UNSUPPORTED_TRANSACTION_VERSION;

describe('toLoggedError', () => {
    it('should reduce an error with no code to its name and message', () => {
        expect(toLoggedError(new TypeError('unexpected shape'))).toEqual({
            message: 'unexpected shape',
            name: 'TypeError',
        });
    });

    it('should find the code under two causes and drop the host that the last cause names', () => {
        // The shape of a DNS failure in the inspector: its own error over the error of `fetch` over the error of Node.
        const dnsError = Object.assign(new Error(`getaddrinfo ENOTFOUND ${HOST}`), { code: 'ENOTFOUND' });
        const error = Object.assign(
            new Error('Upstream source is unavailable: fetch failed', {
                cause: new TypeError('fetch failed', { cause: dnsError }),
            }),
            { name: 'SourceUnavailableError' },
        );

        expect(toLoggedError(error)).toEqual({
            code: 'ENOTFOUND',
            message: 'Upstream source is unavailable: fetch failed',
            name: 'SourceUnavailableError',
        });
    });

    it('should give the code of a SolanaError in the cause', () => {
        const cause = new SolanaError(VERSION_CODE, { __serverMessage: 'Transaction version (2) is not supported.' });

        expect(toLoggedError(new Error('Unsupported transaction version: 2', { cause }))).toEqual({
            code: VERSION_CODE,
            message: 'Unsupported transaction version: 2',
            name: 'Error',
        });
    });

    it('should prefer the code of the error to the code of its cause', () => {
        const cause = Object.assign(new Error('connect failed'), { code: 'ECONNREFUSED' });
        const error = Object.assign(new Error('idl error 4', { cause }), { code: 4 });

        expect(toLoggedError(error).code).toBe(4);
    });

    it('should stop on a cause chain that holds a cycle', () => {
        const error = new Error('outer');
        error.cause = new Error('inner', { cause: error });

        expect(toLoggedError(error)).toEqual({ message: 'outer', name: 'Error' });
    });

    it.each([
        ['a URL', new Error(`Failed to parse URL from https://${HOST}/key`), 'Failed to parse URL from <omitted>'],
        ['a host and a port', new Error('connect ECONNREFUSED localhost:8899'), 'connect ECONNREFUSED <omitted>'],
        ['a host before a full stop', new Error(`No certificate for ${HOST}.`), 'No certificate for <omitted>'],
    ])('should omit %s from the message', (_case, error, message) => {
        expect(toLoggedError(error).message).toBe(message);
    });

    it('should reduce a value that is not an error to its text without a host', () => {
        expect(toLoggedError(`no answer from ${HOST}`)).toEqual({
            message: 'no answer from <omitted>',
            name: 'NonError',
        });
    });
});

describe('getStackFrames', () => {
    it('should give the call sites and no line of the message', () => {
        const frames = getStackFrames(new Error(`fetch failed\n    at https://${HOST}/key`));

        expect(frames).toContain('logged-error.test.ts');
        expect(frames).not.toContain(HOST);
    });
});
