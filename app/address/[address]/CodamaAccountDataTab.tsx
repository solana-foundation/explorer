import type { CodamaIdl } from '@entities/idl';
import { matchesCodamaAccount } from '@features/decode-account-with-idl';
import type { Account } from '@providers/accounts';
import { useMemo } from 'react';

import { NavigationTabLink } from '@/app/shared/ui/navigation-tabs';

/** Load through `React.lazy`: it reaches the Codama decode engine, which most address pages do not need. */
export function CodamaAccountDataTab({ account, idl }: { account: Account; idl: CodamaIdl }) {
    const matches = useMemo(() => matchesCodamaAccount(idl, account), [idl, account]);

    return matches && <NavigationTabLink path="account-data" title="Account Data" />;
}
