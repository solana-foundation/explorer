import type { RpcMemo } from '@entities/transaction-data';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ClusterProvider } from '@/app/providers/cluster';

import { TransactionDetailsDrawer } from '../TransactionDetailsDrawer';

vi.mock('next/navigation', () => import('@/app/__tests__/next-navigation'));

const SIGNATURE = '2JgaFoExampleDetailsDrawerSignaturePlaceholderForStoriesZBbGUabcdefghijkmnopqrstuv';

describe('TransactionDetailsDrawer', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('should show each memo in a numbered row and copy it as written on chain', async () => {
        const writeText = vi.fn<(text: string) => Promise<void>>().mockResolvedValue(undefined);
        vi.stubGlobal('navigator', { clipboard: { writeText } });
        renderDrawer([
            { text: '\u0015PAYOUT-EX-4c3424e7', type: 'text' },
            { text: 'CTX-3b70c2c9', type: 'text' },
        ]);

        expect(screen.getByText('Memo 1')).toBeInTheDocument();
        expect(screen.getByText('PAYOUT-EX-4c3424e7')).toBeInTheDocument();
        expect(screen.getByText('Memo 2')).toBeInTheDocument();
        expect(screen.getByText('CTX-3b70c2c9')).toBeInTheDocument();
        for (const button of screen.getAllByRole('button', { name: 'Copy memo' })) {
            fireEvent.click(button);
        }
        expect(writeText.mock.calls).toEqual([['\u0015PAYOUT-EX-4c3424e7'], ['CTX-3b70c2c9']]);
        await screen.findAllByRole('button', { name: 'Copied memo' });
    });

    it('should show a memo that is not UTF-8 as a placeholder without a copy button', () => {
        renderDrawer([{ type: 'notUtf8' }]);

        expect(screen.getByText('not UTF-8')).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Copy memo' })).not.toBeInTheDocument();
    });
});

function renderDrawer(memos: RpcMemo[]): void {
    render(
        <ClusterProvider>
            <TransactionDetailsDrawer
                open
                onOpenChange={() => {}}
                signature={SIGNATURE}
                slot={312_456_789}
                blockTime={1_764_573_015}
                memos={memos}
                statusLabel="Success"
                statusVariant="success"
                rowTransaction={{ status: 'loading' }}
            />
        </ClusterProvider>,
    );
}
