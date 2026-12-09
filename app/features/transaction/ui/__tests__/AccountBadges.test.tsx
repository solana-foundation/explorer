import { gen } from '@__fixtures__/gen';
import type { ParsedMessage, ParsedMessageAccount } from '@solana/web3.js';
import { render, screen } from '@testing-library/react';
import { describe, expect, test } from 'vitest';

import { AccountBadges } from '../AccountBadges';

const PUBKEY = gen.publicKey(1);

const readonlyAccount: ParsedMessageAccount = {
    pubkey: PUBKEY,
    signer: false,
    source: 'transaction',
    writable: false,
};

const message = { accountKeys: [], addressTableLookups: [], instructions: [] } as unknown as ParsedMessage;

describe('AccountBadges', () => {
    test('should emit no node when no condition matches', () => {
        const { container } = render(
            <AccountBadges index={1} message={message} pubkey={PUBKEY} account={readonlyAccount} />,
        );

        expect(container.childNodes.length).toBe(0);
    });

    test('should emit a node for the fee payer', () => {
        const { container } = render(
            <AccountBadges index={0} message={message} pubkey={PUBKEY} account={readonlyAccount} />,
        );

        expect(container.childNodes.length).toBeGreaterThan(0);
    });

    test('should render the lookup table badge for a lookup-table-sourced account', () => {
        const lookupAccount: ParsedMessageAccount = { ...readonlyAccount, source: 'lookupTable' };

        render(<AccountBadges index={1} message={message} pubkey={PUBKEY} account={lookupAccount} />);

        expect(screen.getByText('Address Table Lookup')).toBeInTheDocument();
    });
});
