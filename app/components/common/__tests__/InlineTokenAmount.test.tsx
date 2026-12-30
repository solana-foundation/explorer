import { gen } from '@__fixtures__/gen';
import { useTokenInfo } from '@entities/token-info';
import { tokenInfo } from '@entities/token-info/__fixtures__/token-info';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { InlineTokenAmount } from '../InlineTokenAmount';

const MINT = gen.mint(1);

vi.mock('@providers/cluster', () => ({ useCluster: () => ({}) }));
vi.mock('@providers/accounts/tokens', async importOriginal => ({
    ...(await importOriginal<typeof import('@providers/accounts/tokens')>()),
    useScaledUiAmountMultiplier: () => ({ multiplier: undefined, status: 'known' }),
}));
vi.mock('@entities/token-info', async importOriginal => ({
    ...(await importOriginal<typeof import('@entities/token-info')>()),
    useTokenInfo: vi.fn(),
}));
vi.mock('@components/common/Address', () => ({ Address: () => <span>USDC</span> }));

describe('InlineTokenAmount', () => {
    it.each([
        ['a verified token', tokenInfo(MINT, true)],
        ['a token that has no listed name', undefined],
    ])('should not mark %s', (_case, info) => {
        vi.mocked(useTokenInfo).mockReturnValue({ tokenInfo: info } as ReturnType<typeof useTokenInfo>);

        render(<InlineTokenAmount mint={MINT} toAmount={() => '5'} />);

        expect(screen.getByText('USDC')).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Unverified' })).not.toBeInTheDocument();
    });

    it('should mark a token that the token list does not verify, and say so in a tooltip', async () => {
        vi.mocked(useTokenInfo).mockReturnValue({ tokenInfo: tokenInfo(MINT, false) } as ReturnType<
            typeof useTokenInfo
        >);
        render(<InlineTokenAmount mint={MINT} toAmount={() => '5'} />);

        await userEvent.hover(screen.getByRole('button', { name: 'Unverified' }));

        expect(await screen.findByRole('tooltip')).toHaveTextContent('Unverified');
    });
});
