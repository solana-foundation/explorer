import { programNameFromIdls, useProgramIdls } from '@entities/idl/@x/program-metadata';
import type { PublicKey } from '@solana/web3.js';
import type { Cluster } from '@utils/cluster';

import { AnchorProgramName } from '@/app/utils/anchor';

// FIXME: missing Storybook story. The story needs a useProgramIdls SWR mock.
export default function ProgramName({
    programId,
    url,
    cluster,
    defaultName,
}: {
    programId: PublicKey;
    url: string;
    defaultName?: string | undefined;
    cluster: Cluster;
}) {
    const { idls } = useProgramIdls(programId.toString(), url, cluster, { suspense: true });
    if (!idls) return <>{defaultName}</>;

    // Legacy Anchor IDLs reach us already converted to Codama roots, so a built Anchor Program can't
    // name them. The shared resolver reads the name off the Codama root (incl. its `legacyAnchorIdl`),
    // regardless of which account the IDL came from; it returns undefined only for a modern Anchor IDL,
    // which AnchorProgramName builds and names.
    const name = programNameFromIdls(idls);
    if (name) return <>{name}</>;
    return <AnchorProgramName programId={programId} url={url} cluster={cluster} defaultName={defaultName} />;
}
