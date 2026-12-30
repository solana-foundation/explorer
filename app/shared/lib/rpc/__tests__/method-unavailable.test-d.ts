import { describe, expectTypeOf, it } from 'vitest';

import { optionalMethod, orUnavailable } from '../method-unavailable';
import type { SolanaRpcTransport } from '../providers';

describe('orUnavailable', () => {
    it('should add only the unavailable value to the answer', () => {
        const answer = orUnavailable(Promise.resolve({ kind: 'ready' as const, total: 1n }));

        expectTypeOf(answer).resolves.toEqualTypeOf<{ kind: 'ready'; total: bigint } | { kind: 'unavailable' }>();
    });
});

describe('optionalMethod', () => {
    it('should keep the type of the transport', () => {
        expectTypeOf(optionalMethod).toEqualTypeOf<(send: SolanaRpcTransport) => SolanaRpcTransport>();
    });
});

describe('SolanaRpcTransport', () => {
    it('should answer with the type that the caller names', () => {
        const send = (transport: SolanaRpcTransport) => transport<{ slot: bigint }>({ payload: {} });

        expectTypeOf(send).returns.resolves.toEqualTypeOf<{ slot: bigint }>();
    });
});
