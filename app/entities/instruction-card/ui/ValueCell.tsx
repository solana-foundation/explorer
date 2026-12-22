'use client';

import { Copyable } from '@components/common/Copyable';
import { Epoch } from '@components/common/Epoch';
import { SolarizedJsonViewer } from '@components/common/JsonViewer';
import { Slot } from '@components/common/Slot';
import { SolBalance } from '@components/common/SolBalance';
import { cn } from '@components/shared/utils';
import React from 'react';

import { Timestamp } from '@/app/components/shared/ui/timestamp';
import { BaseTable } from '@/app/shared/ui/Table';

import type { FieldValue } from '../model/fields';
import { InstructionAddress } from './InstructionAddress';

export function ValueCell({ value, colSpan }: { value: FieldValue; colSpan?: number | undefined }) {
    return (
        <BaseTable.Cell className={cn('text-right', CELL_CLASS[value.kind])} colSpan={colSpan}>
            <FieldValueView value={value} />
        </BaseTable.Cell>
    );
}

const CELL_CLASS: Record<FieldValue['kind'], string | undefined> = {
    address: undefined,
    addresses: undefined,
    bytes: undefined,
    epoch: undefined,
    json: undefined,
    preformatted: undefined,
    slot: undefined,
    sol: undefined,
    string: undefined,
    text: undefined,
    timestamp: 'font-mono',
};

export function FieldValueView({ value }: { value: FieldValue }): React.ReactElement {
    switch (value.kind) {
        case 'address':
            return <InstructionAddress address={value.address} tokenLabel={value.tokenLabel} />;
        case 'addresses':
            return (
                <>
                    {/* The key is the position because a list may hold the same address twice. */}
                    {value.addresses.map((address, i) => (
                        <InstructionAddress key={i} address={address} />
                    ))}
                </>
            );
        case 'sol':
            return <SolBalance lamports={value.lamports} />;
        case 'bytes':
            return <>{`${value.size} byte(s)`}</>;
        case 'epoch':
            return <Epoch epoch={value.epoch} link />;
        case 'slot':
            return <Slot slot={value.slot} link />;
        case 'string':
            return (
                <div className="flex items-baseline">
                    <Copyable text={value.value}>
                        <code className="whitespace-normal break-all">{value.value}</code>
                    </Copyable>
                </div>
            );
        case 'text':
            return <>{value.value}</>;
        case 'timestamp':
            return <Timestamp unixTimestamp={value.unixSeconds} />;
        case 'preformatted':
            return (
                <pre className="mb-0 block w-fit whitespace-pre-wrap [overflow-wrap:anywhere]">
                    {joinLines(value.value)}
                </pre>
            );
        case 'json':
            return (
                <div className="[&_.string-value]:break-all">
                    <SolarizedJsonViewer src={value.value} />
                </div>
            );
    }
}

function joinLines(value: string | ReadonlyArray<string | number>): string {
    return typeof value === 'string' ? value : value.join('\n');
}
