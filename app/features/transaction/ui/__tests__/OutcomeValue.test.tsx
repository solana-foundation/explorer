import { PublicKey } from '@solana/web3.js';
import { render, screen } from '@testing-library/react';

import { OutcomeValue } from '../OutcomeValue';

const PAYER = new PublicKey('9noXzpXnkyEcKF3AeXqUHTdR59V5uvrRBUZ9bwfQwxNq');
const MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';

const mocks = vi.hoisted(() => ({ multiplier: '2' }));

vi.mock('@/app/providers/accounts/tokens', async importOriginal => ({
    ...(await importOriginal<typeof import('@/app/providers/accounts/tokens')>()),
    useScaledUiAmountMultiplier: () => ({ multiplier: mocks.multiplier, status: 'known' }),
}));
vi.mock('@components/common/Address', () => ({ Address: () => <span>address</span> }));

describe('OutcomeValue', () => {
    afterEach(() => {
        mocks.multiplier = '2';
    });

    it('should scale each balance by the multiplier of its mint, as the Tokens card does', () => {
        mocks.multiplier = '1.007474126658766';
        const { container } = render(
            <OutcomeValue
                feePayer={PAYER}
                outcome={{
                    instructions: [],
                    kind: 'balance-change',
                    paid: [
                        {
                            balances: [{ postAmount: 200000000000n, preAmount: 500000000000n }],
                            decimals: 8,
                            kind: 'token',
                            mint: MINT,
                        },
                    ],
                    received: [],
                    subject: PAYER,
                }}
            />,
        );

        expect(container).toHaveTextContent('Paid -3,022.42237998 address');
    });

    it('should state the paid amounts, then the received amounts', () => {
        const { container } = render(
            <OutcomeValue
                feePayer={PAYER}
                outcome={{
                    instructions: [],
                    kind: 'balance-change',
                    paid: [{ delta: -42_665n, kind: 'sol' }],
                    received: [
                        {
                            balances: [{ postAmount: 135_000_000n, preAmount: 0n }],
                            decimals: 6,
                            kind: 'token',
                            mint: MINT,
                        },
                    ],
                    subject: PAYER,
                }}
            />,
        );

        expect(container).toHaveTextContent('Paid -◎0.000042665, received +270 address');
    });

    it('should start the sentence with Received when the subject paid nothing', () => {
        const { container } = render(
            <OutcomeValue
                feePayer={PAYER}
                outcome={{
                    instructions: [],
                    kind: 'balance-change',
                    paid: [],
                    received: [{ delta: 1_000_000_000n, kind: 'sol' }],
                    subject: PAYER,
                }}
            />,
        );

        expect(container.textContent).toBe('Received +◎1');
    });

    it('should link the number of the failed instruction to its card', () => {
        render(
            <OutcomeValue
                feePayer={PAYER}
                outcome={{
                    cause: { code: 6001, index: 2, instruction: undefined, kind: 'program-error-code' },
                    kind: 'failed',
                }}
            />,
        );

        expect(screen.getByRole('link', { name: '#3' })).toHaveAttribute('href', '#ix-3');
    });
});
