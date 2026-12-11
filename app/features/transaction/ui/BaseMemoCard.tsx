import { Copyable } from '@components/common/Copyable';
import { memoLabel, toMemoDisplayText } from '@entities/transaction-data';

import { KeyValueRows, TextValue } from '@/app/shared/ui/key-value';
import { OverviewCard } from '@/app/shared/ui/OverviewCard';

export function BaseMemoCard({ memos }: { memos: string[] }) {
    if (memos.length === 0) return undefined;

    return (
        <OverviewCard id="memo">
            <KeyValueRows
                rows={memos.map((memo, index) => ({
                    label: memoLabel(index, memos.length),
                    value: (
                        <Copyable text={memo}>
                            <TextValue mono={false} preserveWhitespace>
                                {toMemoDisplayText(memo)}
                            </TextValue>
                        </Copyable>
                    ),
                }))}
            />
        </OverviewCard>
    );
}
