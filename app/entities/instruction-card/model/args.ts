import { isAddress } from '@solana/kit';
import { pascalCase, type RootNode, type StructTypeNode, type TypeNode } from 'codama';

import type { FieldValue } from './fields';

export type InstructionArg =
    | { kind: 'leaf'; name: string; type: string; value: FieldValue }
    | { kind: 'group'; name: string; type: string; children: readonly [InstructionArg, ...InstructionArg[]] }
    | { kind: 'empty'; name: string; type: string };

/** The IDL type of decoded data, so its rows show the Rust types of the IDL rather than JavaScript ones. */
export type CodamaArgsSchema = {
    /** The IDL that declares `type`; its defined types resolve the type links inside `type`. */
    root: RootNode;
    type: TypeNode;
};

type DefinedTypes = ReadonlyMap<string, TypeNode>;

export function parseCodamaArgs(data: unknown, schema?: CodamaArgsSchema): readonly InstructionArg[] {
    if (data === undefined) {
        return [];
    }
    const definedTypes = schema ? collectDefinedTypes(schema.root) : new Map<string, TypeNode>();
    if (!isStruct(data)) {
        return [parseArg({ definedTypes, name: 'data', type: schema?.type, value: data })];
    }
    const shape = schema && resolveType(schema.type, definedTypes);
    return parseFields(data, structFieldTypes(shape), definedTypes).filter(arg => arg.name !== 'discriminator');
}

const TAG_KEYS = new Set(['__discriminator', '__kind', '__option']);

function parseFields(
    struct: Record<string, unknown>,
    fieldTypes: ReadonlyMap<string, TypeNode> | undefined,
    definedTypes: DefinedTypes,
): InstructionArg[] {
    return Object.entries(struct)
        .filter(([name]) => !TAG_KEYS.has(name))
        .map(([name, value]) => parseArg({ definedTypes, name, type: fieldTypes?.get(name), value }));
}

type ArgInput = {
    name: string;
    value: unknown;
    /** The IDL type of `value`; without one, the row is labelled by the JavaScript type of `value`. */
    type: TypeNode | undefined;
    definedTypes: DefinedTypes;
};

function parseArg({ name, value, type, definedTypes }: ArgInput): InstructionArg {
    const label = type && rustType(type);
    const shape = type && resolveType(type, definedTypes);

    // Without an IDL type, a two-item array that starts with `base64` is assumed to be bytes.
    if (isEncodedBytes(value) && (!shape || shape.kind === 'bytesTypeNode')) {
        return bytesArg(name, value[1], label ?? 'bytes');
    }
    if (Array.isArray(value) || value instanceof Uint8Array) {
        const items = Array.from(value as ArrayLike<unknown>);
        const children = items.map((item, i) =>
            parseArg({ definedTypes, name: `#${i}`, type: itemType(shape, i), value: item }),
        );
        return group({ children, name, type: label ?? argType(value) });
    }
    if (value instanceof Map) {
        return mapArg({ definedTypes, map: value, name, type: shape?.kind === 'mapTypeNode' ? shape : undefined });
    }
    // `@codama/dynamic-codecs` decodes a map to a plain object, which reads like a struct without its IDL type.
    if (isStruct(value) && shape?.kind === 'mapTypeNode') {
        return mapArg({ definedTypes, map: new Map(Object.entries(value)), name, type: shape });
    }
    if (isStruct(value)) {
        return structArg({ definedTypes, label, name, shape, value });
    }
    if (typeof value === 'string') {
        // An IDL type tells a pubkey from a string that happens to read as one.
        const isKey = isAddress(value) && (!shape || shape.kind === 'publicKeyTypeNode');
        return isKey
            ? { kind: 'leaf', name, type: label ?? argType(value), value: { address: value, kind: 'address' } }
            : { kind: 'leaf', name, type: label ?? argType(value), value: { kind: 'string', value } };
    }
    return { kind: 'leaf', name, type: label ?? argType(value), value: { kind: 'text', value: String(value) } };
}

function structArg({
    name,
    value,
    label,
    shape,
    definedTypes,
}: {
    name: string;
    value: Record<string, unknown>;
    label: string | undefined;
    shape: TypeNode | undefined;
    definedTypes: DefinedTypes;
}): InstructionArg {
    const option = value['__option'];
    if (label && option === 'None') {
        return { kind: 'leaf', name, type: label, value: { kind: 'text', value: 'None' } };
    }

    const variantName = typeof value['__kind'] === 'string' ? value['__kind'] : undefined;
    const fieldTypes =
        variantName !== undefined
            ? variantFieldTypes(shape, variantName, definedTypes)
            : option === 'Some'
              ? optionFieldTypes(shape)
              : structFieldTypes(shape);
    const children = parseFields(value, fieldTypes, definedTypes);

    if (variantName !== undefined) {
        // A defined enum reads as `Type::Variant`; an inline one has no name to show.
        const enumName = label && label !== 'enum' ? label : undefined;
        // An enum variant without a payload is a plain value.
        if (children.length === 0) {
            return { kind: 'leaf', name, type: enumName ?? 'enum', value: { kind: 'text', value: variantName } };
        }
        return group({ children, name, type: enumName ? `${enumName}::${variantName}` : variantName });
    }
    return group({ children, name, type: label ?? groupType(value) });
}

function mapArg({
    name,
    map,
    type,
    definedTypes,
}: {
    name: string;
    map: Map<unknown, unknown>;
    type: Extract<TypeNode, { kind: 'mapTypeNode' }> | undefined;
    definedTypes: DefinedTypes;
}): InstructionArg {
    const entryType = type ? `(${rustType(type.key)}, ${rustType(type.value)})` : 'object';
    const children = Array.from(map, ([key, value], i) =>
        group({
            children: [
                parseArg({ definedTypes, name: 'key', type: type?.key, value: key }),
                parseArg({ definedTypes, name: 'value', type: type?.value, value }),
            ],
            name: `#${i}`,
            type: entryType,
        }),
    );
    return group({ children, name, type: type ? rustType(type) : `Map[${map.size}]` });
}

// A longer value starts collapsed, so one blob does not push the other fields off the screen.
const MAX_INLINE_BASE64_LENGTH = 256;

function bytesArg(name: string, base64: string, type: string): InstructionArg {
    if (base64 === '') {
        return { kind: 'empty', name, type };
    }
    const value: FieldValue = { kind: 'string', value: base64 };
    if (base64.length <= MAX_INLINE_BASE64_LENGTH) {
        return { kind: 'leaf', name, type, value };
    }
    return group({ children: [{ kind: 'leaf', name: 'base64', type: 'string', value }], name, type });
}

function group({ name, type, children }: { name: string; type: string; children: InstructionArg[] }): InstructionArg {
    const [first, ...rest] = children;
    return first ? { children: [first, ...rest], kind: 'group', name, type } : { kind: 'empty', name, type };
}

function groupType(value: Record<string, unknown>): string {
    if (value['__kind']) {
        return String(value['__kind']);
    }
    if (value['__option']) {
        return `Option(${String(value['__option'])})`;
    }
    return 'object';
}

/** The Type column of a list or a scalar. */
export function argType(value: unknown): string {
    if (Array.isArray(value) || value instanceof Uint8Array) {
        return `Array[${value.length}]`;
    }
    if (typeof value === 'string') {
        return isAddress(value) ? 'pubkey' : 'string';
    }
    if (value === null) {
        return 'null';
    }
    return typeof value === 'bigint' ? 'bignum' : typeof value;
}

/** How a type node reads in Rust source. */
export function rustType(type: TypeNode): string {
    switch (type.kind) {
        case 'numberTypeNode':
            return type.format;
        case 'booleanTypeNode':
            return 'bool';
        case 'publicKeyTypeNode':
            return 'Pubkey';
        case 'stringTypeNode':
            return 'String';
        case 'bytesTypeNode':
            return 'Vec<u8>';
        case 'fixedSizeTypeNode':
            return type.type.kind === 'bytesTypeNode' ? `[u8; ${type.size}]` : rustType(type.type);
        case 'arrayTypeNode':
            return type.count.kind === 'fixedCountNode'
                ? `[${rustType(type.item)}; ${type.count.value}]`
                : `Vec<${rustType(type.item)}>`;
        case 'setTypeNode':
            return `HashSet<${rustType(type.item)}>`;
        case 'mapTypeNode':
            return `HashMap<${rustType(type.key)}, ${rustType(type.value)}>`;
        case 'tupleTypeNode':
            return `(${(type.items ?? []).map(rustType).join(', ')})`;
        case 'optionTypeNode':
        case 'remainderOptionTypeNode':
        case 'zeroableOptionTypeNode':
            return `Option<${rustType(type.item)}>`;
        case 'definedTypeLinkNode':
            return pascalCase(type.name);
        case 'structTypeNode':
            return 'struct';
        case 'enumTypeNode':
            return 'enum';
        case 'amountTypeNode':
        case 'solAmountTypeNode':
        case 'dateTimeTypeNode':
            return rustType(type.number);
        case 'sizePrefixTypeNode':
        case 'hiddenPrefixTypeNode':
        case 'hiddenSuffixTypeNode':
        case 'sentinelTypeNode':
        case 'preOffsetTypeNode':
        case 'postOffsetTypeNode':
            return rustType(type.type);
    }
}

// Bounds a chain of type links, so an IDL whose types link to each other cannot loop.
const MAX_TYPE_DEPTH = 32;

/** The type that gives `type` its shape: the target of a type link, or the type inside a wrapper that only changes the encoding. */
function resolveType(type: TypeNode, definedTypes: DefinedTypes): TypeNode | undefined {
    let current: TypeNode | undefined = type;
    for (let depth = 0; current && depth < MAX_TYPE_DEPTH; depth++) {
        switch (current.kind) {
            case 'definedTypeLinkNode':
                current = definedTypes.get(current.name);
                break;
            case 'fixedSizeTypeNode':
            case 'sizePrefixTypeNode':
            case 'hiddenPrefixTypeNode':
            case 'hiddenSuffixTypeNode':
            case 'sentinelTypeNode':
            case 'preOffsetTypeNode':
            case 'postOffsetTypeNode':
                current = current.type;
                break;
            case 'amountTypeNode':
            case 'solAmountTypeNode':
            case 'dateTimeTypeNode':
                current = current.number;
                break;
            default:
                return current;
        }
    }
    return undefined;
}

function collectDefinedTypes(root: RootNode): DefinedTypes {
    const programs = [root.program, ...(root.additionalPrograms ?? [])];
    // The root program wins a name that another program also defines.
    return new Map(
        programs
            .flatMap(program => program.definedTypes ?? [])
            .reverse()
            .map(definedType => [definedType.name, definedType.type]),
    );
}

function fieldTypesOf(struct: StructTypeNode): ReadonlyMap<string, TypeNode> {
    return new Map((struct.fields ?? []).map(field => [field.name, field.type]));
}

function structFieldTypes(shape: TypeNode | undefined): ReadonlyMap<string, TypeNode> | undefined {
    return shape?.kind === 'structTypeNode' ? fieldTypesOf(shape) : undefined;
}

function optionFieldTypes(shape: TypeNode | undefined): ReadonlyMap<string, TypeNode> | undefined {
    switch (shape?.kind) {
        case 'optionTypeNode':
        case 'remainderOptionTypeNode':
        case 'zeroableOptionTypeNode':
            return new Map([['value', shape.item]]);
        default:
            return undefined;
    }
}

function variantFieldTypes(
    shape: TypeNode | undefined,
    variantName: string,
    definedTypes: DefinedTypes,
): ReadonlyMap<string, TypeNode> | undefined {
    if (shape?.kind !== 'enumTypeNode') return undefined;
    const variant = (shape.variants ?? []).find(candidate => pascalCase(candidate.name) === variantName);
    switch (variant?.kind) {
        case 'enumStructVariantTypeNode':
            return structFieldTypes(resolveType(variant.struct as TypeNode, definedTypes));
        case 'enumTupleVariantTypeNode':
            // The decoder puts the items of a tuple variant under `fields`.
            return new Map([['fields', variant.tuple as TypeNode]]);
        default:
            return undefined;
    }
}

function itemType(shape: TypeNode | undefined, index: number): TypeNode | undefined {
    switch (shape?.kind) {
        case 'arrayTypeNode':
        case 'setTypeNode':
            return shape.item;
        case 'tupleTypeNode':
            return shape.items?.at(index);
        default:
            return undefined;
    }
}

/** The `[encoding, data]` pair that `@codama/dynamic-parsers` decodes a `bytesTypeNode` to. */
function isEncodedBytes(value: unknown): value is ['base64', string] {
    return Array.isArray(value) && value.length === 2 && value[0] === 'base64' && typeof value[1] === 'string';
}

function isStruct(value: unknown): value is Record<string, unknown> {
    return (
        typeof value === 'object' &&
        value !== null &&
        !Array.isArray(value) &&
        !(value instanceof Uint8Array) &&
        !(value instanceof Map)
    );
}
