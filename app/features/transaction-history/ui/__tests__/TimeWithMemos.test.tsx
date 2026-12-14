import type { RpcMemo } from '@entities/transaction-data';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { TimeWithMemos } from '../TimeWithMemos';

const BLOCK_TIME = 1_764_573_015;
const PAYOUT = 'PAYOUT-EX-4c3424e7-9692-475c-be3f-92b100b8323c';
const HASH = '0x1796903591fc8ae719b4e63cdafcf2ac82cc8d4918c30e078adf45a980cfe17b';

describe('TimeWithMemos', () => {
    it('should show each memo without hidden characters on its own line under the time and in a tooltip', () => {
        render(<TimeWithMemos blockTime={BLOCK_TIME} memos={[text(`\u0015${PAYOUT}`), text(HASH)]} />);

        const time = screen.getByRole('button');
        const payout = screen.getByText(PAYOUT);
        const hash = screen.getByText(HASH);
        expect(time.compareDocumentPosition(payout) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(payout.compareDocumentPosition(hash) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(payout).toHaveAttribute('title', PAYOUT);
        expect(hash).toHaveAttribute('title', HASH);
    });

    it('should show a URL in a memo as plain text', () => {
        render(<TimeWithMemos blockTime={BLOCK_TIME} memos={[text('https://example.com/order/42')]} />);

        expect(screen.getByText('https://example.com/order/42')).toBeInTheDocument();
        expect(screen.queryByRole('link')).not.toBeInTheDocument();
    });

    it('should show the first 5 memos and the count of the other memos', () => {
        const memos = ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7'].map(text);
        render(<TimeWithMemos blockTime={BLOCK_TIME} memos={memos} />);

        expect(screen.getByText('m5')).toBeInTheDocument();
        expect(screen.queryByText('m6')).not.toBeInTheDocument();
        expect(screen.getByText('+2 more')).toBeInTheDocument();
    });

    it('should show 5 memos without a count', () => {
        render(<TimeWithMemos blockTime={BLOCK_TIME} memos={['m1', 'm2', 'm3', 'm4', 'm5'].map(text)} />);

        expect(screen.getByText('m5')).toBeInTheDocument();
        expect(screen.queryByText(content => content.endsWith('more'))).not.toBeInTheDocument();
    });

    it('should show a memo that is not UTF-8 as a placeholder without a tooltip', () => {
        render(<TimeWithMemos blockTime={BLOCK_TIME} memos={[{ type: 'notUtf8' }]} />);

        expect(screen.getByText('not UTF-8')).not.toHaveAttribute('title');
    });
});

function text(memo: string): RpcMemo {
    return { text: memo, type: 'text' };
}
