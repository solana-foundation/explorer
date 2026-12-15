import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { decodeLock } from '../../__tests__/__fixtures__/genesis-idl';
import { PAUSED_LOCK, PAUSED_NOW_LOCK } from '../../__tests__/__fixtures__/lock-accounts';
import { readVestingLock } from '../../lib/read-vesting-lock';
import { BaseVestingLockRows } from '../BaseVestingLockRows';

vi.mock('@components/common/Address', () => ({ Address: ({ address }: { address: string }) => address }));

// GVEXP, the token PAUSED_NOW_LOCK belongs to, was created at this time.
const GVEXP_CREATED = 1_793_216_025;

describe('BaseVestingLockRows', () => {
    it('should show a linear end that a pause moved back, and say so', () => {
        render(<BaseVestingLockRows lock={readVestingLock(decodeLock(PAUSED_LOCK), 1_791_402_130)} decimals={6} />);

        // Configured to end at 19:46:49 UTC; paused for 124 s. The start had passed, so it keeps its time.
        expect(
            screen.getByText(
                'Oct 7, 2026 at 19:36:49 UTC to Oct 7, 2026 at 19:48:53 UTC (moved back by pauses), every 60 seconds',
            ),
        ).toBeInTheDocument();
        expect(screen.getByText('124 seconds')).toBeInTheDocument();
    });

    it('should give a lock paused now its earliest times and the pause so far', () => {
        render(
            <BaseVestingLockRows
                lock={readVestingLock(decodeLock(PAUSED_NOW_LOCK), GVEXP_CREATED + 5 * 86_400)}
                decimals={6}
            />,
        );

        expect(
            screen.getByText(
                'Oct 28, 2026 at 19:33:45 UTC to Nov 12, 2026 at 19:33:39 UTC (at the earliest, paused), every 1 day',
            ),
        ).toBeInTheDocument();
        expect(screen.getByText('5 days so far')).toBeInTheDocument();
    });
});
