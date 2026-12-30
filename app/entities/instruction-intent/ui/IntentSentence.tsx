import { InlineAddress } from '@components/common/InlineAddress';
import { abbreviateAddress } from '@components/shared/address';
import type { Address as KitAddress } from '@solana/kit';

import type { IntentSentencePart } from '../lib/intent';

export function IntentSentence({ parts }: { parts: readonly IntentSentencePart[] }) {
    return (
        <div className="m-0 text-sm leading-normal text-white [overflow-wrap:anywhere]" data-testid="intent-sentence">
            {/* Index key: one address can appear twice in a sentence */}
            {parts.map((part, index) =>
                part.kind === 'address' ? (
                    <SentenceAddress key={index} address={part.address} />
                ) : (
                    <span key={index}>{part.text}</span>
                ),
            )}
        </div>
    );
}

function SentenceAddress({ address }: { address: KitAddress }) {
    return (
        <InlineAddress
            address={address}
            link
            noNicknameEditing
            fallbackText={abbreviateAddress(address, { head: 5, tail: 5 })}
        />
    );
}
