import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { BaseMemoCard } from '../BaseMemoCard';

describe('BaseMemoCard', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('should show the memo without hidden characters and copy it as written on chain', async () => {
        const writeText = vi.fn<(text: string) => Promise<void>>().mockResolvedValue(undefined);
        vi.stubGlobal('navigator', { clipboard: { writeText } });
        const { container } = render(<BaseMemoCard memos={['\u0015PAYOUT-EX-4c3424e7']} />);

        expect(screen.getByText('PAYOUT-EX-4c3424e7')).toBeInTheDocument();
        // eslint-disable-next-line testing-library/no-container, testing-library/no-node-access -- the copy icon has no role or label
        const copyIcon = container.querySelector('svg');
        expect(copyIcon).not.toBeNull();
        await userEvent.click(copyIcon as SVGElement);
        expect(writeText).toHaveBeenCalledWith('\u0015PAYOUT-EX-4c3424e7');
    });

    it('should render nothing without memos', () => {
        const { container } = render(<BaseMemoCard memos={[]} />);

        expect(container).toBeEmptyDOMElement();
    });
});
