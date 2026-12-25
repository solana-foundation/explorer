import getInstructionCardScrollAnchorId from '@/app/utils/get-instruction-card-scroll-anchor-id';

import type { Explanation } from '../model/explanation';
import { ExplanationSegments } from './ExplanationSegments';

/** The title and the footnote stand on the left, and the text on the right. A phone shows them in one column. */
export function ExplanationText({ explanation }: { explanation: Explanation }) {
    const { failure, headline, note, steps } = explanation;
    const title = KIND_TITLE[explanation.kind];
    return (
        // The gaps shrink inwards: 12px around the text, 8px between its parts, 4px between the steps. The first column is
        // `LABEL_WIDTH`, so the text starts in line with the values of the Summary rows under it.
        <div className="flex flex-col gap-3 md:grid md:grid-cols-[clamp(84px,20%,240px)_minmax(0,1fr)] md:grid-rows-[auto_1fr] md:items-baseline md:gap-x-dk-4 md:gap-y-1">
            {title && <div className="text-base font-medium leading-6 text-white">{title}</div>}
            {/* 560px holds about 75 characters of this type, the longest line that is easy to read. */}
            <div className="flex min-w-0 max-w-[560px] flex-col gap-2 text-pretty text-sm leading-normal text-white [overflow-wrap:anywhere] md:col-start-2 md:row-span-2 md:row-start-1">
                <div>
                    <ExplanationSegments segments={headline} />
                </div>
                {failure && (
                    <div className="text-destructive">
                        <ExplanationSegments segments={failure} isFailure />
                    </div>
                )}
                {steps.length > 0 && (
                    <ul className="m-0 flex list-disc flex-col gap-1 pl-4">
                        {steps.map((step, index) => (
                            // The steps of one answer never reorder, and two steps can hold the same text.
                            <li key={index}>
                                <ExplanationSegments segments={step.segments} />{' '}
                                {step.instructions.map(number => (
                                    <a
                                        key={number}
                                        className="ml-1"
                                        href={`#${getInstructionCardScrollAnchorId([number])}`}
                                    >
                                        #{number}
                                    </a>
                                ))}
                            </li>
                        ))}
                    </ul>
                )}
                {note && (
                    <div>
                        <ExplanationSegments segments={note} />
                    </div>
                )}
            </div>
            <p className="m-0 text-pretty text-xs text-outer-space-300 md:col-start-1">
                AI-generated from on-chain data. Check it against the details below.
            </p>
        </div>
    );
}

const KIND_TITLE: Record<Explanation['kind'], string | undefined> = {
    deploy: 'Program deploy',
    mint: 'Mint',
    // The page title already says "Transaction", so an unnamed kind gets no title of its own.
    other: undefined,
    stake: 'Stake',
    swap: 'Swap',
    transfer: 'Transfer',
    vote: 'Vote',
};
