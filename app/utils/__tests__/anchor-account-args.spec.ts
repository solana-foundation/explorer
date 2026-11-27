import type { Idl } from '@coral-xyz/anchor';
import type { IdlTypeDef } from '@coral-xyz/anchor/dist/cjs/idl';
import { describe, expect, it } from 'vitest';

import { anchorAccountArgs } from '../anchor';

// A modern Anchor account whose only field is an enum with unit (payload-less) variants — the shape the
// anchor coder returns as `{ quoteToken: {} }`.
const idl = {
    accounts: [],
    instructions: [],
    types: [
        {
            name: 'FeeOn',
            type: { kind: 'enum', variants: [{ name: 'QuoteToken' }, { name: 'BothToken' }] },
        },
    ],
} as unknown as Idl;

const poolState = {
    name: 'PoolState',
    type: { fields: [{ name: 'ammCreatorFeeOn', type: { defined: { name: 'FeeOn' } } }], kind: 'struct' },
} as unknown as IdlTypeDef;

describe('anchorAccountArgs', () => {
    // r4627894113: a unit enum variant must render its name, not an empty value.
    it('should render a unit enum variant as its name', () => {
        const [arg] = anchorAccountArgs({ ammCreatorFeeOn: { quoteToken: {} } }, poolState, idl);

        expect(arg).toMatchObject({ kind: 'leaf', value: { kind: 'text', value: 'Quote Token' } });
    });
});
