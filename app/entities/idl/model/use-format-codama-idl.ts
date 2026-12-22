'use client';

import type { IdlType } from '@coral-xyz/anchor/dist/cjs/idl';
import {
    type EnumTypeNode,
    type InstructionAccountNode,
    type InstructionNode,
    isNode,
    type PdaNode,
    type PdaValueNode,
    type RegisteredPdaSeedNode,
    type TypeNode,
    type ValueNode,
} from 'codama';
import { useMemo } from 'react';

import { arrayOrEmpty } from '@/app/shared/lib/array';
import { Logger } from '@/app/shared/lib/logger';

import type { CodamaIdl } from '../lib/types';
import { formatConstants } from './formatters/format-constants';
import { formatEvents } from './formatters/format-events';
import type { FieldType, FormattedIdl, PdaData, StructField } from './formatters/formatted-idl';

function parseEnumNodeVariants(type: EnumTypeNode): string[] {
    return arrayOrEmpty(type.variants).map(variant => {
        switch (variant.kind) {
            case 'enumStructVariantTypeNode':
                return `${variant.name} ${parseTypeNodeFieldType(variant.struct)}`;
            case 'enumTupleVariantTypeNode':
                return `${variant.name} ${parseTypeNodeFieldType(variant.tuple)}`;
            default:
                return variant.name;
        }
    });
}

function parseValueNodeValue(valueNode: ValueNode): string {
    switch (valueNode.kind) {
        case 'arrayValueNode':
            return `array(${arrayOrEmpty(valueNode.items)
                .map(item => parseValueNodeValue(item))
                .join(', ')})`;
        case 'bytesValueNode':
            // TODO: decode data?
            // return `${valueNode.data}: ${valueNode.encoding}`;
            return valueNode.data;
        case 'booleanValueNode':
            return `${valueNode.boolean}`;
        case 'constantValueNode':
            return `${parseValueNodeValue(valueNode.value)}: ${parseTypeNodeFieldType(valueNode.type)}`;
        case 'mapValueNode':
            return JSON.stringify(
                arrayOrEmpty(valueNode.entries).map(entry => ({
                    key: parseValueNodeValue(entry.key),
                    value: parseValueNodeValue(entry.value),
                })),
            );
        case 'noneValueNode':
            return 'none';
        case 'enumValueNode':
            return valueNode.variant;
        case 'numberValueNode':
            return valueNode.number.toString();
        case 'publicKeyValueNode':
            return valueNode.publicKey;
        case 'setValueNode':
            return arrayOrEmpty(valueNode.items)
                .map(item => parseValueNodeValue(item))
                .join(', ');
        case 'someValueNode':
            return parseValueNodeValue(valueNode.value);
        case 'stringValueNode':
            return valueNode.string;
        case 'structValueNode':
            return JSON.stringify(
                arrayOrEmpty(valueNode.fields).map(field => ({
                    name: field.name,
                    value: parseValueNodeValue(field.value),
                })),
            );
        case 'tupleValueNode':
            return `tuple(${arrayOrEmpty(valueNode.items)
                .map(item => parseValueNodeValue(item))
                .join(', ')})`;
        default:
            return JSON.stringify(valueNode);
    }
}

export function parseTypeNodeFieldType(type: TypeNode): string {
    switch (type.kind) {
        case 'amountTypeNode':
            return `amount(${type.number} ${type?.unit} decimals[${type?.decimals}])`;
        case 'booleanTypeNode':
            return 'bool';
        case 'bytesTypeNode':
            return 'bytes';
        case 'arrayTypeNode':
            if (type.count.kind === 'fixedCountNode') {
                return `array(${parseTypeNodeFieldType(type.item)}, ${type.count.value})`;
            }
            return `vec(${parseTypeNodeFieldType(type.item)})`;
        case 'dateTimeTypeNode':
            return `dateTime(${parseTypeNodeFieldType(type.number)})`;
        case 'definedTypeLinkNode':
            return `${type.name}${type.program ? ` (${type.program.name})` : ''}`;
        case 'enumTypeNode':
            Logger.warn('[idl] Handle each node separately', { kind: type.kind });
            return parseEnumNodeVariants(type).join(' | ');
        case 'fixedSizeTypeNode':
            return `array(${parseTypeNodeFieldType(type.type)},${type.size})`;
        case 'hiddenPrefixTypeNode':
            return `prefix(${arrayOrEmpty(type.prefix)
                .map(p => p.value)
                .join(', ')}) ${parseTypeNodeFieldType(type.type)}`;
        case 'hiddenSuffixTypeNode':
            return `suffix(${arrayOrEmpty(type.suffix)
                .map(s => s.value)
                .join(', ')}) ${parseTypeNodeFieldType(type.type)}`;
        case 'mapTypeNode':
            return `map(${parseTypeNodeFieldType(type.key)}, ${parseTypeNodeFieldType(type.value)})`;
        case 'numberTypeNode':
            return `${type.format}`;
        case 'optionTypeNode':
            return `option(${parseTypeNodeFieldType(type.item)})`;
        case 'postOffsetTypeNode':
            return `postOffset(${parseTypeNodeFieldType(type.type)})`;
        case 'preOffsetTypeNode':
            return `preOffset(${parseTypeNodeFieldType(type.type)})`;
        case 'publicKeyTypeNode':
            return 'pubkey';
        case 'remainderOptionTypeNode':
            return `remainderOption(${parseTypeNodeFieldType(type.item)})`;
        case 'sentinelTypeNode':
            return `sentinel(${type.sentinel.value})`;
        case 'setTypeNode':
            return `set(${parseTypeNodeFieldType(type.item)})`;
        case 'sizePrefixTypeNode':
            if (type.type.kind === 'stringTypeNode' && type.type.encoding === 'utf8') {
                return 'string';
            }
            return `sizePrefix(${parseTypeNodeFieldType(type.type)})`;
        case 'solAmountTypeNode':
            return `solAmount(${parseTypeNodeFieldType(type.number)})`;
        case 'stringTypeNode':
            return type.encoding === 'utf8' ? 'string' : `string:${type.encoding}`;
        case 'structTypeNode':
            Logger.warn('[idl] Handle each node separately', { kind: type.kind });
            // Keep field names for inline structs (e.g. named enum struct-variants) so they read
            // `{ name: type, … }` rather than a bare positional type list.
            return `{ ${arrayOrEmpty(type.fields)
                .map(field => `${field.name}: ${parseTypeNodeFieldType(field.type)}`)
                .join(', ')} }`;
        case 'tupleTypeNode':
            Logger.warn('[idl] Handle each node separately', { kind: type.kind });
            return arrayOrEmpty(type.items)
                .map(item => parseTypeNodeFieldType(item))
                .join(', ');
        case 'zeroableOptionTypeNode':
            return `zeroOption(${parseTypeNodeFieldType(type.item)})`;

        default:
            return JSON.stringify(type);
    }
}

function isIxAccountNodePda(account: InstructionAccountNode): boolean {
    if (account.defaultValue?.kind === 'pdaValueNode') return true;
    if (account.defaultValue?.kind === 'conditionalValueNode') {
        return (
            account.defaultValue.ifTrue?.kind === 'pdaValueNode' ||
            account.defaultValue.ifFalse?.kind === 'pdaValueNode'
        );
    }

    return false;
}

function parseTypeNode(data: TypeNode): FieldType | null {
    if (!data) return null;

    switch (data.kind) {
        case 'structTypeNode': {
            const fields: StructField[] = arrayOrEmpty(data.fields).map(field => ({
                name: field.name,
                type: parseTypeNodeFieldType(field.type),
            }));
            return { fields, kind: 'struct' };
        }
        case 'enumTypeNode': {
            const variants: string[] = parseEnumNodeVariants(data);
            return { kind: 'enum', variants };
        }

        default:
            return {
                kind: 'type',
                type: parseTypeNodeFieldType(data),
            };
    }
}

export function getUniqPdaNodesFromIxs(ixs: InstructionNode[]): PdaValueNode[] {
    const uniqPdas = new Map<string, PdaValueNode>();
    ixs.forEach(ix => {
        arrayOrEmpty(ix.accounts).forEach(acc => {
            if (!isIxAccountNodePda(acc)) return;
            if (acc.defaultValue?.kind === 'conditionalValueNode') {
                const { ifTrue, ifFalse } = acc.defaultValue;
                const truePda = ifTrue && isNode(ifTrue, 'pdaValueNode') ? ifTrue : undefined;
                const falsePda = ifFalse && isNode(ifFalse, 'pdaValueNode') ? ifFalse : undefined;
                if (truePda && !uniqPdas.has(truePda.pda.name)) uniqPdas.set(truePda.pda.name, truePda);
                if (falsePda && !uniqPdas.has(falsePda.pda.name)) uniqPdas.set(falsePda.pda.name, falsePda);
                return;
            }
            if (uniqPdas.get(acc.name)) return;
            uniqPdas.set(acc.name, acc.defaultValue as PdaValueNode);
        });
    });

    return Array.from(uniqPdas.values());
}

function getSeedName(seed: RegisteredPdaSeedNode): string {
    if (seed.kind === 'variablePdaSeedNode') {
        return seed.name;
    } else if (seed.kind === 'constantPdaSeedNode') {
        return seed.value.kind === 'programIdValueNode' ? 'programId' : parseValueNodeValue(seed.value);
    } else {
        return 'seed kind not supported';
    }
}

function getSeedDocs(seed: RegisteredPdaSeedNode): string[] {
    if (seed.kind === 'variablePdaSeedNode') {
        return seed.docs || [];
    } else if (seed.kind === 'constantPdaSeedNode') {
        return [];
    } else {
        return [];
    }
}

function getSeedsFromPda(pda: PdaNode): PdaData['seeds'] {
    return arrayOrEmpty(pda.seeds).map(seed => ({
        docs: getSeedDocs(seed),
        kind: 'type',
        name: getSeedName(seed),
        type: parseTypeNodeFieldType(seed.type),
    }));
}

export function useFormatCodamaIdl(idl?: CodamaIdl): FormattedIdl | null {
    return useMemo(() => (idl ? formatCodamaIdl(idl) : null), [idl]);
}

export function formatCodamaIdl(idl: CodamaIdl): FormattedIdl {
    const linkedPdas = new Map<string, PdaNode>(arrayOrEmpty(idl.program.pdas).map(item => [item.name, item]));
    const uniqPdaNodes = getUniqPdaNodesFromIxs(arrayOrEmpty(idl.program.instructions));

    const formattedIdl: FormattedIdl = {
        accounts: idl.program.accounts?.map(acc => ({
            docs: acc.docs || [],
            fieldType: parseTypeNode(acc.data),
            name: acc.name,
        })),
        constants: formatConstants(idl.legacyConstants),
        errors: idl.program.errors?.map(err => ({
            code: err.code.toString(),
            message: err.message || '',
            name: err.name,
        })),
        // Pre-0.30 Anchor events don't survive the Codama conversion, so render them from the originals
        // carried on the root. Native Codama IDLs have no legacy events and fall through to undefined.
        events: formatEvents(idl.legacyEvents),
        instructions: idl.program.instructions?.map(ix => ({
            accounts: arrayOrEmpty(ix.accounts).map(acc => {
                return {
                    docs: acc.docs || [],
                    name: acc.name,
                    optional: acc.isOptional,
                    pda: isIxAccountNodePda(acc),
                    signer: !!acc.isSigner,
                    writable: acc.isWritable,
                };
            }),
            // Filter out auto-filled arguments (e.g. discriminators) that Codama marks as omitted
            args:
                ix.arguments
                    ?.filter(arg => arg.defaultValueStrategy !== 'omitted')
                    .map(arg => {
                        const rawType = typeNodeToIdlType(arg.type);
                        return {
                            docs: arg.docs || [],
                            name: arg.name,
                            type: parseTypeNodeFieldType(arg.type),
                            ...(rawType !== undefined && { rawType }),
                        };
                    }) || [],
            docs: ix.docs || [],
            name: ix.name,
        })),
        pdas: uniqPdaNodes?.map(pdaValueNode => {
            const { pda } = pdaValueNode;
            const linkedPda = linkedPdas.get(pda.name);
            return {
                docs: linkedPda?.docs || [],
                name: pda.name,
                seeds:
                    pda.kind === 'pdaLinkNode' ? (linkedPda ? getSeedsFromPda(linkedPda) : []) : getSeedsFromPda(pda),
            };
        }),
        types: idl.program.definedTypes?.map(item => ({
            docs: item.docs || [],
            fieldType: parseTypeNode(item.type),
            name: item.name,
        })),
    };
    return formattedIdl;
}

/**
 * Convert a Codama TypeNode to an Anchor-compatible IdlType.
 * Used to populate rawType on ArgField so that vec/array detection
 * and array-length extraction work the same as for Anchor IDLs.
 */
function typeNodeToIdlType(type: TypeNode): IdlType | undefined {
    switch (type.kind) {
        case 'numberTypeNode':
            return type.format as IdlType;
        case 'booleanTypeNode':
            return 'bool';
        case 'publicKeyTypeNode':
            return 'pubkey';
        case 'stringTypeNode':
            return 'string';
        case 'bytesTypeNode':
            return 'bytes';
        case 'arrayTypeNode': {
            const item = typeNodeToIdlType(type.item);
            if (!item) return undefined;
            if (type.count.kind === 'fixedCountNode') {
                return { array: [item, type.count.value] };
            }
            return { vec: item };
        }
        case 'setTypeNode': {
            const item = typeNodeToIdlType(type.item);
            if (!item) return undefined;
            return { vec: item };
        }
        case 'optionTypeNode':
        case 'remainderOptionTypeNode':
        case 'zeroableOptionTypeNode': {
            const item = typeNodeToIdlType(type.item);
            if (!item) return undefined;
            return { option: item };
        }
        case 'fixedSizeTypeNode': {
            const inner = typeNodeToIdlType(type.type);
            if (!inner) return undefined;
            return { array: [inner, type.size] };
        }
        case 'definedTypeLinkNode':
            return { defined: { name: type.name } };
        // Wrapper types — delegate to inner
        case 'sizePrefixTypeNode':
            if (type.type.kind === 'stringTypeNode') return 'string';
            return typeNodeToIdlType(type.type);
        case 'hiddenPrefixTypeNode':
        case 'hiddenSuffixTypeNode':
            return typeNodeToIdlType(type.type);
        case 'postOffsetTypeNode':
        case 'preOffsetTypeNode':
        case 'sentinelTypeNode':
            return typeNodeToIdlType(type.type);
        case 'solAmountTypeNode':
        case 'amountTypeNode':
        case 'dateTimeTypeNode':
            return typeNodeToIdlType(type.number);
        default:
            return undefined;
    }
}
