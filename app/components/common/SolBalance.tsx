import { lamportsToSolString } from '@utils/index';

export function SolBalance({ lamports }: { lamports: number | bigint }) {
    return <span className="font-mono">◎{lamportsToSolString(lamports)}</span>;
}
