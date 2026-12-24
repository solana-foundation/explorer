import { describe, expect, it } from 'vitest';

import { httpError } from '@/app/__tests__/rpc-errors';

import { toLoggedError } from '../logged-error';

const HOST = 'key.rpc.address';

describe('toLoggedError', () => {
    it('should keep the code of the cause and drop the host that the cause names', () => {
        const error = Object.assign(new TypeError('fetch failed'), {
            cause: Object.assign(new Error(`getaddrinfo ENOTFOUND ${HOST}`), { code: 'ENOTFOUND' }),
        });

        expect(toLoggedError(error)).toEqual({ code: 'ENOTFOUND', message: 'fetch failed', name: 'TypeError' });
    });

    it('should give the numeric code of a SolanaError', () => {
        expect(toLoggedError(httpError(403))).toMatchObject({ code: expect.any(Number), name: 'SolanaError' });
    });

    it.each([
        ['a URL', new Error(`Failed to parse URL from https://${HOST}/key`), 'Failed to parse URL from <omitted>'],
        ['a host and a port', new Error('connect ECONNREFUSED localhost:8899'), 'connect ECONNREFUSED <omitted>'],
        ['a host before a full stop', new Error(`No certificate for ${HOST}.`), 'No certificate for <omitted>'],
        ['a host in a value that is not an error', `no answer from ${HOST}`, 'no answer from <omitted>'],
    ])('should omit %s from the message', (_case, error, message) => {
        expect(toLoggedError(error).message).toBe(message);
    });
});
