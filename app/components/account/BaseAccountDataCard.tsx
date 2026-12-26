import { ArgRows, type InstructionArg } from '@entities/instruction-card';

import { Card, CardHeader, CardTitle } from '@/app/shared/ui/Card';
import { BaseTable } from '@/app/shared/ui/Table';

/** The fields of an account that an IDL decoded. */
export function BaseAccountDataCard({ title, args }: { title: string; args: readonly InstructionArg[] }) {
    return (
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
    );
}
