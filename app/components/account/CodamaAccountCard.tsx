import { ErrorCard } from '@components/common/ErrorCard';
import { ArgRows, codamaScalarTypeLabels, parseCodamaArgs } from '@entities/instruction-card';
import { IdlStandard } from '@explorer/idl-decode';
import { decodeAccountWithIdl } from '@explorer/idl-decode/codama';
import type { Account } from '@providers/accounts';
import { capitalizeFirstLetter } from '@utils/index';
import type { RootNode } from 'codama';
import { useEffect, useMemo } from 'react';

import { Logger } from '@/app/shared/lib/logger';
import { Card, CardHeader, CardTitle } from '@/app/shared/ui/Card';
import { BaseTable } from '@/app/shared/ui/Table';

type CodamaAccountDecode = Extract<ReturnType<typeof decodeAccountWithIdl>, { kind: IdlStandard.Codama }>;

type DecodeResult =
    | { kind: 'ok'; accountName: string | undefined; programName: string | undefined; decode: CodamaAccountDecode }
    | { kind: 'failed'; errors: readonly unknown[] };

function decodeCodamaAccount(idl: RootNode, rawData: Uint8Array): DecodeResult {
    const decode = decodeAccountWithIdl(idl as unknown as Parameters<typeof decodeAccountWithIdl>[0], rawData);
    if (decode.kind !== IdlStandard.Codama) {
        return { errors: decode.kind === 'unknown' ? decode.errors : [], kind: 'failed' };
    }

    const path = decode.decoded.path as ReadonlyArray<{
        kind?: string;
        name?: string;
        program?: { name?: string };
    }>;
    const programName = path[0]?.program?.name;
    const accountName = [...path].reverse().find(node => node?.kind === 'accountNode')?.name;

    return { accountName, decode, kind: 'ok', programName };
}

export function CodamaAccountCard({ account, idls }: { account: Account; idls: readonly RootNode[] }) {
    const { lamports } = account;
    const rawData = account.data.raw;

    const decoded = useMemo(() => {
        if (!rawData) return undefined;
        // Collect every IDL's decode error so a total miss surfaces the real cause, not just the last attempt.
        const errors: unknown[] = [];
        for (const idl of idls) {
            const result = decodeCodamaAccount(idl, rawData);
            if (result.kind === 'ok') return result;
            errors.push(...result.errors);
        }
        return { errors, kind: 'failed' as const };
    }, [idls, rawData]);

    useEffect(() => {
        if (decoded?.kind === 'failed' && decoded.errors.length > 0) {
            Logger.error(new Error('[account:codama] Failed to decode account data', { cause: decoded.errors[0] }), {
                sentry: true,
                sentryExtras: { programAddress: account.owner.toString() },
            });
        }
    }, [decoded, account.owner]);

    // eslint-disable-next-line unicorn/no-null -- a React component returns null to render nothing
    if (lamports === undefined) return null;
    if (!decoded || decoded.kind === 'failed') {
        return <ErrorCard text="Failed to decode account data according to the program interface" />;
    }

    const argTypes = codamaScalarTypeLabels(decoded.decode);
    const args = parseCodamaArgs(decoded.decode.decoded.data, argTypes);
    if (args.length === 0) {
        return <ErrorCard text="No account data to display for the program interface" />;
    }

    const title =
        [decoded.programName, decoded.accountName]
            .filter((part): part is string => Boolean(part))
            .map(capitalizeFirstLetter)
            .join(': ') || 'Account';

    return (
        <div>
            <Card ui="dashkit">
                <CardHeader ui="dashkit" density="compact">
                    <CardTitle as="h3" ui="dashkit">
                        {title}
                    </CardTitle>
                </CardHeader>
                <BaseTable ui="dashkit" variant="card" density="even" labels="muted" nowrap>
                    <BaseTable.Head>
                        <BaseTable.Row>
                            <BaseTable.HeaderCell className="w-px">Field</BaseTable.HeaderCell>
                            {/* Below md each row shows its type under the field name, so the Type column collapses. */}
                            <BaseTable.HeaderCell className="w-px max-md:!p-0">
                                <span className="max-md:hidden">Type</span>
                            </BaseTable.HeaderCell>
                            <BaseTable.HeaderCell className="w-px">Value</BaseTable.HeaderCell>
                        </BaseTable.Row>
                    </BaseTable.Head>
                    <BaseTable.Body>
                        <ArgRows args={args} />
                    </BaseTable.Body>
                </BaseTable>
            </Card>
        </div>
    );
}
