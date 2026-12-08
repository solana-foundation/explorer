import { MemoField } from '@features/transaction-history/ui/MemoField';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

describe('MemoField', () => {
    it('should show a placeholder without a copy action when the RPC has no memo', () => {
        render(<MemoField memo={null} />);

        expect(screen.getByText('---')).toBeInTheDocument();
        expect(screen.queryByRole('button')).not.toBeInTheDocument();
    });

    it('should strip only the leading length marker and copy the original RPC value', async () => {
        const user = userEvent.setup();
        const memo = '[15] Invoice [42]   ';
        render(<MemoField memo={memo} />);

        expect(screen.getByText('Invoice [42]')).toBeInTheDocument();
        await user.click(screen.getByRole('button', { name: 'Copy memo' }));
        expect(await navigator.clipboard.readText()).toBe(memo);
    });

    it('should truncate at 25 characters by default and reveal the full text on keyboard focus', async () => {
        const user = userEvent.setup();
        const memo = 'Payment reference [42] for invoice 7';
        render(<MemoField memo={memo} />);

        await user.tab();
        expect(screen.getByRole('button', { name: 'Payment reference [42] fo…' })).toHaveFocus();
        expect(await screen.findByRole('tooltip')).toHaveTextContent(memo);
    });

    it('should use the configured preview length without splitting a Unicode code point', () => {
        render(<MemoField memo="[6] 🧾42" truncateLength={1} />);

        expect(screen.getByRole('button', { name: '🧾…' })).toBeInTheDocument();
    });
});
