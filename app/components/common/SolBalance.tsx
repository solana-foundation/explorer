import { lamportsToSolString } from '@utils/index';

export function SolBalance({
    lamports,
    maximumFractionDigits = 9,
}: {
    lamports: number | bigint;
    maximumFractionDigits?: number;
}) {
    return <span className="font-mono">◎{lamportsToSolString(lamports, maximumFractionDigits)}</span>;
}
