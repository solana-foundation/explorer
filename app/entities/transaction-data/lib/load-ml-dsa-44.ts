import type { verifyMlDsa44 } from '@explorer/parsers/ml-dsa-44';

/** A failed load of the ML-DSA chunk, which a page reload can fix, unlike an invalid signature. */
export class MlDsa44LoadError extends Error {
    override readonly name = 'MlDsa44LoadError';

    constructor(options: { cause: unknown }) {
        super('Could not load the ML-DSA-44 verifier', options);
    }
}

/** On demand, so the ML-DSA code stays out of the First Load JS of the inspector routes. */
export async function loadMlDsa44(): Promise<typeof verifyMlDsa44> {
    try {
        return (await import('@explorer/parsers/ml-dsa-44')).verifyMlDsa44;
    } catch (error) {
        throw new MlDsa44LoadError({ cause: error });
    }
}
