import type { ConcurrentMerkleTreeAccount } from '@explorer/decoder-account-compression';

import { type KeyValueRow, KeyValueRows } from '@/app/shared/ui/key-value';
import { OverviewCard } from '@/app/shared/ui/OverviewCard';

import { Address } from '../common/Address';
import { Slot } from '../common/Slot';

export function ConcurrentMerkleTreeCard({ tree }: { tree: ConcurrentMerkleTreeAccount }) {
    const {
        authority,
        canopyDepth,
        creationSlot,
        currentRoot,
        maxBufferSize,
        maxDepth,
        rightMostIndex,
        sequenceNumber,
    } = tree;

    const rows: KeyValueRow[] = [
        { label: 'Authority', value: <Address address={authority} raw /> },
        { label: 'Creation Slot', value: <Slot slot={creationSlot} link /> },
        { label: 'Max Depth', value: <span className="font-mono">{maxDepth}</span> },
        { label: 'Max Buffer Size', value: <span className="font-mono">{maxBufferSize}</span> },
        { label: 'Canopy Depth', value: <span className="font-mono">{canopyDepth}</span> },
        { label: 'Current Sequence Number', value: <span className="font-mono">{sequenceNumber.toString()}</span> },
        { label: 'Current Root', value: <Address address={currentRoot} raw /> },
        { label: 'Current Number of Leaves', value: <span className="font-mono">{rightMostIndex}</span> },
        {
            label: 'Remaining Leaves',
            value: <span className="font-mono">{Math.pow(2, maxDepth) - rightMostIndex}</span>,
        },
        { label: 'Max Possible Leaves', value: <span className="font-mono">{Math.pow(2, maxDepth)}</span> },
    ];

    return (
        <OverviewCard title="Concurrent Merkle Tree">
            <KeyValueRows rows={rows} />
        </OverviewCard>
    );
}
