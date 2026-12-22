import { getAnchorIdlsWithAccounts, getCodamaIdlsWithAccounts, useAnchorProgram, useProgramIdls } from '@entities/idl';
import { useCluster } from '@providers/cluster';
import type { PublicKey } from '@solana/web3.js';

import { NavigationTabLink } from '@/app/shared/ui/navigation-tabs';

export function AccountDataTab({ programId }: { programId: PublicKey }) {
    const { url, cluster } = useCluster();
    const { idls } = useProgramIdls(programId.toString(), url, cluster);
    const { program } = useAnchorProgram({
        cluster,
        programAddress: programId.toString(),
        select: getAnchorIdlsWithAccounts,
        url,
    });

    // Show the tab for a modern Anchor program, or a legacy Anchor IDL (converted to a Codama root) that
    // declares accounts. Gate the Codama check on `legacyAnchorIdl`: a native Codama IDL (System, Token, …)
    // also declares account types but carries no `legacyAnchorIdl`, so it gets no tab.
    const hasConvertedAnchorAccounts = !!idls && getCodamaIdlsWithAccounts(idls).some(idl => !!idl.legacyAnchorIdl);
    if (!program && !hasConvertedAnchorAccounts) {
        // eslint-disable-next-line unicorn/no-null -- a React component returns null to render nothing
        return null;
    }

    return <NavigationTabLink path="anchor-account" title="Anchor Data" />;
}
