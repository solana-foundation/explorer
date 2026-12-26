import { getAnchorIdlsWithAccounts, getCodamaIdlsWithAccounts, useAnchorProgram, useProgramIdls } from '@entities/idl';
// Deliberately import from `lib/program-address`, NOT from `index`, which pulls the client and pako.
import { isPmpAccount } from '@entities/pmp-account/lib/program-address';
import type { Account } from '@providers/accounts';
import { useCluster } from '@providers/cluster';
import React from 'react';
import { ErrorBoundary } from 'react-error-boundary';

import { Logger } from '@/app/shared/lib/logger';
import { NavigationTabLink } from '@/app/shared/ui/navigation-tabs';

const CodamaAccountDataTab = React.lazy(() =>
    import('./CodamaAccountDataTab').then(mod => ({ default: mod.CodamaAccountDataTab })),
);

export function AccountDataTab({ account }: { account: Account }) {
    const { url, cluster } = useCluster();
    const programAddress = account.owner.toBase58();
    const { idls } = useProgramIdls(programAddress, url, cluster);
    const { program } = useAnchorProgram({ cluster, programAddress, select: getAnchorIdlsWithAccounts, url });

    if (program) {
        return <NavigationTabLink path="anchor-account" title="Anchor Data" />;
    }

    const codamaIdl = idls && getCodamaIdlsWithAccounts(idls).at(0);
    // A PMP account has its own card behind a static "Account Data" tab.
    // The RPC returns no raw data for an account it parses, and a wallet has none, so neither loads the decode engine.
    if (!codamaIdl || !account.data.raw?.length || isPmpAccount(account)) {
        // eslint-disable-next-line unicorn/no-null -- a React component returns null to render nothing
        return null;
    }

    return (
        // A failed chunk load costs the tab, not the page.
        <ErrorBoundary
            // eslint-disable-next-line unicorn/no-null -- `fallback` takes null to render nothing
            fallback={null}
            onError={error => Logger.warn('[address] Failed to show the Codama account data tab', { error })}
        >
            <CodamaAccountDataTab account={account} idl={codamaIdl} />
        </ErrorBoundary>
    );
}
