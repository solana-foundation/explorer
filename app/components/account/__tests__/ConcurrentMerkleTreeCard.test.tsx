import { address } from '@solana/kit';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { ConcurrentMerkleTreeCard } from '@/app/components/account/ConcurrentMerkleTreeCard';

vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams() }));

vi.mock('@/app/components/common/Address', () => ({
    Address: ({ address }: { address: string }) => <span>{address}</span>,
}));

const AUTHORITY = address('Bu1bGgCCCH1WrYzLBh3J4DBjGNm9RcjC9d2DBYbR1bu1');
const ROOT = address('6d9djPUDEKsqn3niGPXnEsYq7PoVVJeZCUne2HZn6FfG');

describe('ConcurrentMerkleTreeCard', () => {
    it('should show each tree field under its label', () => {
        render(
            <ConcurrentMerkleTreeCard
                tree={{
                    authority: AUTHORITY,
                    canopyDepth: 8,
                    creationSlot: 261_967_139n,
                    currentRoot: ROOT,
                    maxBufferSize: 64,
                    maxDepth: 14,
                    rightMostIndex: 11_287,
                    sequenceNumber: 124_998n,
                }}
            />,
        );

        const expected = {
            Authority: AUTHORITY,
            'Canopy Depth': '8',
            'Creation Slot': '261,967,139',
            'Current Number of Leaves': '11287',
            'Current Root': ROOT,
            'Current Sequence Number': '124998',
            'Max Buffer Size': '64',
            'Max Depth': '14',
            'Max Possible Leaves': '16384',
            'Remaining Leaves': '5097',
        };
        expect(Object.fromEntries(Object.keys(expected).map(label => [label, readKeyValue(label)]))).toEqual(expected);
    });
});

function readKeyValue(label: string): string | null | undefined {
    return screen.getByText(label).nextElementSibling?.textContent;
}
