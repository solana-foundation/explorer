import { getNodeCodec, getValueNodeVisitor } from '@codama/dynamic-codecs';
import { isFixedSize } from '@solana/kit';
import {
    type AccountNode,
    getRecordLinkablesVisitor,
    isNode,
    LinkableDictionary,
    type Node,
    NodeStack,
    resolveNestedTypeNode,
    type RootNode,
    type StructFieldTypeNode,
    visit,
} from 'codama';

import { VESTING_LOCK_ACCOUNT_NAME } from './decode-vesting-lock';

/** Where a `getProgramAccounts` `memcmp` filter looks. */
export type VestingLockFilters = {
    /** The lock's discriminator bytes and their offset. */
    discriminator: { offset: number; bytes: Uint8Array };
    /** Byte offset of the lock's token mint (`bucket.baseMint`). */
    mintOffset: number;
};

type CodecPath = Parameters<typeof getNodeCodec>[0];

/**
 * The filters that find every vesting lock of a mint, read from the Genesis IDL: the account's discriminator, and
 * the offset of its mint. Throws when the IDL has no lock account or the mint does not sit at a fixed offset.
 */
export function getVestingLockFilters(idl: RootNode): VestingLockFilters {
    const account = (idl.program.accounts ?? []).find(({ name }) => name === VESTING_LOCK_ACCOUNT_NAME);
    if (!account) throw new Error(`The Genesis IDL has no ${VESTING_LOCK_ACCOUNT_NAME} account`);

    return {
        discriminator: discriminatorOf(idl, account),
        mintOffset: offsetOf(idl, account, ['bucket', 'baseMint']),
    };
}

function discriminatorOf(idl: RootNode, account: AccountNode): VestingLockFilters['discriminator'] {
    const discriminator = (account.discriminators ?? []).find(node => isNode(node, 'fieldDiscriminatorNode'));
    if (!discriminator || !isNode(discriminator, 'fieldDiscriminatorNode')) {
        throw new Error(`The Genesis IDL gives ${account.name} no field discriminator`);
    }
    const field = structFields(account.data).find(({ name }) => name === discriminator.name);
    if (!field?.defaultValue) throw new Error(`The Genesis IDL gives ${account.name} no discriminator value`);

    const path: Node[] = [idl, idl.program, account, account.data, field];
    const linkables = new LinkableDictionary();
    visit(idl, getRecordLinkablesVisitor(linkables));
    const value = visit(field.defaultValue, getValueNodeVisitor(linkables, { stack: new NodeStack(path) }));
    return {
        bytes: Uint8Array.from(getNodeCodec(path as unknown as CodecPath).encode(value)),
        offset: discriminator.offset,
    };
}

/** The byte offset of a nested field, following struct fields and links to defined struct types. */
function offsetOf(idl: RootNode, account: AccountNode, names: readonly string[]): number {
    let offset = 0;
    let fields = structFields(account.data);
    let parents: Node[] = [idl, idl.program, account, account.data];

    names.forEach((name, depth) => {
        const index = fields.findIndex(field => field.name === name);
        const field = fields.at(index);
        if (index === -1 || !field) {
            throw new Error(`The Genesis IDL has no field ${names.slice(0, depth + 1).join('.')}`);
        }
        offset += fields.slice(0, index).reduce((sum, before) => sum + fixedSize(parents, before), 0);
        if (depth === names.length - 1) return;

        const { type } = field;
        const linked = isNode(type, 'definedTypeLinkNode')
            ? (idl.program.definedTypes ?? []).find(definedType => definedType.name === type.name)
            : undefined;
        if (!linked || !isNode(linked.type, 'structTypeNode')) {
            throw new Error(`The Genesis IDL field ${name} is not a struct`);
        }
        fields = linked.type.fields ?? [];
        parents = [idl, idl.program, linked, linked.type];
    });
    return offset;
}

function structFields(data: AccountNode['data']): readonly StructFieldTypeNode[] {
    return resolveNestedTypeNode(data).fields ?? [];
}

function fixedSize(parents: Node[], field: StructFieldTypeNode): number {
    const codec = getNodeCodec([...parents, field] as unknown as CodecPath);
    if (!isFixedSize(codec)) throw new Error(`The Genesis IDL field ${field.name} has no fixed size`);
    return codec.fixedSize;
}
