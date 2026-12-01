import { HelpCircle } from 'react-feather';

import type { VerificationSource } from '../lib/types';

const ICON_SIZE = 16;

export function VerificationIcon({
    verificationFoundSources,
    isLoading,
}: {
    isLoading?: boolean | undefined;
    verificationFoundSources: VerificationSource[];
}): React.ReactElement | null {
    if (isLoading) {
        return <HelpCircle className="text-gray-500" size={ICON_SIZE} />;
    }
    if (verificationFoundSources.length) {
        return null;
    }

    return <HelpCircle className="text-gray-500" size={ICON_SIZE} />;
}
