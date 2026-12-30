import type { Delegation, PlanWithAddress } from '@solana/subscriptions';
import { describe, expectTypeOf, it } from 'vitest';

import type { useWalletDelegations, useWalletPlans } from '../model/useWalletSubscriptions';

describe('wallet subscriptions', () => {
    it('should keep the decoded delegations', () => {
        expectTypeOf<NonNullable<ReturnType<typeof useWalletDelegations>['data']>>().toEqualTypeOf<{
            delegations: Delegation[];
            delegationsReceived: Delegation[];
        }>();
    });

    it('should keep the decoded plans', () => {
        expectTypeOf<NonNullable<ReturnType<typeof useWalletPlans>['data']>>().toEqualTypeOf<{
            plans: PlanWithAddress[];
        }>();
    });
});
