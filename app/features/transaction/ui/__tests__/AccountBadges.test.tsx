import { gen } from '@__fixtures__/gen';
import type { TransactionAccount } from '@explorer/parsers/transaction';
import { address } from '@solana/kit';
import { render, screen } from '@testing-library/react';
import { describe, expect, test } from 'vitest';

import { AccountBadges } from '../AccountBadges';

const readonlyAccount: TransactionAccount = {
    address: address(gen.address(1)),
    signer: false,
    source: 'static',
    writable: false,
};

describe('AccountBadges', () => {
    test('should emit no node when no condition matches', () => {
        const { container } = render(<AccountBadges index={1} account={readonlyAccount} isProgram={false} />);

        expect(container.childNodes.length).toBe(0);
    });

    test('should emit a node for the fee payer', () => {
        const { container } = render(<AccountBadges index={0} account={readonlyAccount} isProgram={false} />);

        expect(container.childNodes.length).toBeGreaterThan(0);
    });

    test('should render the lookup table badge for a lookup-table-sourced account', () => {
        const lookupAccount: TransactionAccount = { ...readonlyAccount, source: 'lookupTable' };

        render(<AccountBadges index={1} account={lookupAccount} isProgram={false} />);

        expect(screen.getByText('Address Table Lookup')).toBeInTheDocument();
    });
});
