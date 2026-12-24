import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, test, vi } from 'vitest';

vi.mock('next/navigation');

import { gen } from '@__fixtures__/gen';

import { removeNickname, setNickname } from '@/app/features/nicknames/lib/nicknames';
import { ClusterProvider } from '@/app/providers/cluster';

import { Address } from '../Address';
import { InlineAddress } from '../InlineAddress';

const PUBKEY = gen.publicKey(1);

describe('Address nickname editor', () => {
    test('should show no dialog until the button opens it', async () => {
        renderAddress();

        await screen.findByTitle('Edit nickname');
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    test('should open the editor for the address', async () => {
        renderAddress();

        await userEvent.click(screen.getByTitle('Edit nickname'));

        const dialog = await screen.findByRole('dialog');
        expect(dialog).toHaveTextContent('Edit Nickname');
        expect(dialog).toHaveTextContent(PUBKEY.toBase58());
    });

    test('should close the editor on Cancel', async () => {
        renderAddress();
        await userEvent.click(screen.getByTitle('Edit nickname'));
        await screen.findByRole('dialog');

        await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));

        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    });

    test('should open the editor again after a close', async () => {
        renderAddress();
        await userEvent.click(screen.getByTitle('Edit nickname'));
        await userEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

        await userEvent.click(screen.getByTitle('Edit nickname'));

        expect(await screen.findByRole('dialog')).toHaveTextContent('Edit Nickname');
    });
});

describe('Address with a nickname', () => {
    afterEach(() => removeNickname(PUBKEY.toBase58()));

    test('should show the nickname and the address in a cell', async () => {
        setNickname(PUBKEY.toBase58(), 'Treasury');
        renderAddress(<Address pubkey={PUBKEY} link />);

        const address = PUBKEY.toBase58();
        // jsdom has no layout, so the address always truncates.
        expect((await screen.findByRole('link')).textContent).toBe(
            `"Treasury"${address.slice(0, 5)}…${address.slice(-5)}`,
        );
    });

    test('should show only the nickname in a sentence', async () => {
        setNickname(PUBKEY.toBase58(), 'Treasury');
        renderAddress(<InlineAddress pubkey={PUBKEY} link />);

        expect((await screen.findByRole('link')).textContent).toBe('"Treasury"');
    });

    test('should show the address on hover in a sentence when the row is wide enough for it', async () => {
        const clientWidth = vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(1000);
        setNickname(PUBKEY.toBase58(), 'Treasury');
        renderAddress(<InlineAddress pubkey={PUBKEY} link />);

        await userEvent.hover(await screen.findByRole('link'));

        expect(await screen.findByRole('tooltip')).toHaveTextContent(PUBKEY.toBase58());
        clientWidth.mockRestore();
    });
});

function renderAddress(address = <Address pubkey={PUBKEY} />) {
    return render(<ClusterProvider>{address}</ClusterProvider>);
}
