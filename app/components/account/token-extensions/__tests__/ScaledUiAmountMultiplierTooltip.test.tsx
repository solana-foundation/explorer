import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import ScaledUiAmountMultiplierTooltip from '../ScaledUiAmountMultiplierTooltip';

describe('ScaledUiAmountMultiplierTooltip', () => {
    it('should say that the multiplier is unknown when the status is unknown', async () => {
        render(
            <ScaledUiAmountMultiplierTooltip
                rawAmount={{ amount: 1000n, decimals: 0 }}
                scaledUiAmountMultiplier={{ status: 'unknown' }}
            />,
        );

        await userEvent.hover(screen.getByRole('button'));

        expect(await screen.findByRole('tooltip')).toHaveTextContent('multiplier is unknown');
    });

    it('should show every digit of the unscaled amount', async () => {
        render(
            <ScaledUiAmountMultiplierTooltip
                rawAmount={{ amount: 9007199254740993n, decimals: 6 }}
                scaledUiAmountMultiplier={{ multiplier: '2', status: 'known' }}
            />,
        );

        await userEvent.hover(screen.getByRole('button'));

        expect(await screen.findByRole('tooltip')).toHaveTextContent('Scaled 9,007,199,254.740993 by 2');
    });
});
