import { describe, expect, it } from 'vitest';

import { parseAnchorErrorLog } from '../parse-anchor-error-log';

describe('parseAnchorErrorLog', () => {
    it('should read the name, the code and the message of an AnchorError line', () => {
        const line =
            'Program log: AnchorError thrown in programs/pump-amm/src/instructions/buy.rs:258. Error Code: BuySlippageBelowMinBaseAmountOut. Error Number: 6040. Error Message: buy: slippage - would buy less tokens than expected min_base_amount_out.';

        expect(parseAnchorErrorLog(line)).toEqual({
            code: 6040,
            message: 'buy: slippage - would buy less tokens than expected min_base_amount_out.',
            name: 'BuySlippageBelowMinBaseAmountOut',
        });
        expect(
            parseAnchorErrorLog(
                'Program log: AnchorError caused by account: pool. Error Code: ConstraintSeeds. Error Number: 2006. Error Message: A seeds constraint was violated.',
            ),
        ).toMatchObject({ code: 2006, name: 'ConstraintSeeds' });
    });

    it('should return undefined for a line that is not an AnchorError line', () => {
        expect(parseAnchorErrorLog('Program log: Instruction: Buy')).toBeUndefined();
        expect(
            parseAnchorErrorLog(
                'Program pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA failed: custom program error: 0x1798',
            ),
        ).toBeUndefined();
        expect(
            parseAnchorErrorLog('Program log: Error Code: Fake. Error Number: 1. Error Message: x.'),
        ).toBeUndefined();
    });
});
