import { Tooltip, TooltipContent, TooltipTrigger } from '@components/shared/ui/tooltip';
import { formatTokenAmount, type TokenAmount } from '@entities/token-amount';
import { type ScaledUiAmountMultiplier } from '@providers/accounts/tokens';
import { Info } from 'react-feather';

function ScaledUiAmountMultiplierTooltip({
    rawAmount,
    scaledUiAmountMultiplier,
}: {
    rawAmount: TokenAmount;
    scaledUiAmountMultiplier: ScaledUiAmountMultiplier;
}) {
    if (scaledUiAmountMultiplier.status === 'loading') {
        return null;
    }
    if (scaledUiAmountMultiplier.status === 'known' && scaledUiAmountMultiplier.multiplier === undefined) {
        return null;
    }

    return (
        <Tooltip>
            <TooltipTrigger className="border-0 bg-transparent p-0">
                <Info color="white" size={13} className="ml-1.5" style={{ transform: 'translate(-2px, -1px)' }} />
            </TooltipTrigger>
            <TooltipContent>
                <div className="min-w-36 max-w-16">
                    {scaledUiAmountMultiplier.status === 'unknown'
                        ? 'The scaled ui amount multiplier is unknown'
                        : `Scaled ${formatTokenAmount(rawAmount)} by ${scaledUiAmountMultiplier.multiplier} due to the scaled ui amount extension on the mint`}
                </div>
            </TooltipContent>
        </Tooltip>
    );
}
export default ScaledUiAmountMultiplierTooltip;
