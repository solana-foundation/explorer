import type { ComponentProps } from 'react';

import { InlineAddress } from './InlineAddress';

/** An address in a sentence that states a failure: it takes the colour of the sentence, unless `tone` sets another. */
export function FailedSentenceAddress({ tone = 'inherit', ...props }: ComponentProps<typeof InlineAddress>) {
    return (
        // No nickname button and no wrap after the address: either one separates it from the punctuation that follows.
        <span className="whitespace-nowrap">
            <InlineAddress {...props} noNicknameEditing tone={tone} />
        </span>
    );
}
