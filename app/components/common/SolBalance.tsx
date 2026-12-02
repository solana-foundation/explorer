import { lamportsToSolString } from '@utils/index';
import React from 'react';

export function SolBalance({ lamports }: { lamports: number | bigint }) {
    return <span className="font-mono">◎{lamportsToSolString(lamports)}</span>;
}
