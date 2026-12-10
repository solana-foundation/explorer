/**
 * This is a port of the anchor command `anchor idl convert` to TypeScript.
 */
import type { Idl } from '@coral-xyz/anchor';
import type {
    IdlAccount,
    IdlConst,
    IdlDefinedFields,
    IdlEnumVariant,
    IdlErrorCode,
    IdlEvent,
    IdlField,
    IdlInstruction,
    IdlInstructionAccountItem,
    IdlInstructionAccounts,
    IdlMetadata,
    IdlType,
    IdlTypeDef,
    IdlTypeDefined,
    IdlTypeDefTy,
} from '@coral-xyz/anchor/dist/cjs/idl';
import { sha256 } from '@noble/hashes/sha256';
import { snakeCase } from 'change-case';

import { isCodamaRoot } from '../../lib/utils';
import { isLeafTupleU8String, parseAnchorType_U8_PathTuple } from './type-handlers/leaf-tuple-type-handler';
import { parseHomogeneousTuple } from './type-handlers/tuple-type-handlers';

// Legacy types based on the Rust structs
// Should be included in next minor release of anchor
export interface LegacyIdl {
    version: string;
    name: string;
    docs?: string[];
    constants: LegacyIdlConst[];
    instructions: LegacyIdlInstruction[];
    accounts: LegacyIdlTypeDefinition[];
    types: LegacyIdlTypeDefinition[];
    events?: LegacyIdlEvent[];
    errors?: LegacyIdlErrorCode[];
    metadata?: any;
}

interface LegacyIdlConst {
    name: string;
    type: LegacyIdlType;
    value: string;
}

interface LegacyIdlInstruction {
    name: string;
    docs?: string[];
    accounts: LegacyIdlAccountItem[];
    args: LegacyIdlField[];
    returns?: LegacyIdlType;
}

interface LegacyIdlTypeDefinition {
    name: string;
    docs?: string[];
    type: LegacyIdlTypeDefinitionTy;
}

type LegacyIdlTypeDefinitionTy =
    | { kind: 'struct'; fields: LegacyIdlField[] }
    | { kind: 'enum'; variants: LegacyIdlEnumVariant[] }
    | { kind: 'alias'; value: LegacyIdlType };

interface LegacyIdlField {
    name: string;
    docs?: string[];
    type: LegacyIdlType;
}

interface LegacyIdlEnumVariant {
    name: string;
    fields?: LegacyEnumFields;
}

type LegacyEnumFields = LegacyIdlField[] | LegacyIdlType[];

interface LegacyIdlEvent {
    name: string;
    fields: LegacyIdlEventField[];
}

interface LegacyIdlEventField {
    name: string;
    type: LegacyIdlType;
    index: boolean;
}

interface LegacyIdlErrorCode {
    code: number;
    name: string;
    msg?: string;
}

type LegacyIdlAccountItem = LegacyIdlAccount | LegacyIdlAccounts;

interface LegacyIdlAccount {
    name: string;
    isMut: boolean;
    isSigner: boolean;
    isOptional?: boolean;
    docs?: string[];
    pda?: LegacyIdlPda;
    relations: string[];
}

interface LegacyIdlAccounts {
    name: string;
    accounts: LegacyIdlAccountItem[];
}

interface LegacyIdlPda {
    seeds: LegacyIdlSeed[];
    programId?: LegacyIdlSeed;
}

type LegacyIdlSeed =
    | { kind: 'const'; type: LegacyIdlType; value: any }
    | { kind: 'arg'; type: LegacyIdlType; path: string }
    | { kind: 'account'; type: LegacyIdlType; account?: string; path: string };

type LegacyIdlType =
    | 'bool'
    | 'u8'
    | 'i8'
    | 'u16'
    | 'i16'
    | 'u32'
    | 'i32'
    | 'u64'
    | 'i64'
    | 'u128'
    | 'i128'
    | 'f32'
    | 'f64'
    | 'bytes'
    | 'string'
    | 'publicKey'
    | { vec: LegacyIdlType }
    | { option: LegacyIdlType }
    | { defined: string }
    | { array: [LegacyIdlType, number] }
    | { generic: string }
    | { definedWithTypeArgs: { name: string; args: LegacyIdlDefinedTypeArg[] } };

type LegacyIdlDefinedTypeArg = { generic: string } | { value: string } | { type: LegacyIdlType };

function convertLegacyIdl(legacyIdl: LegacyIdl, programAddress?: string): Idl {
    const address: string | undefined = programAddress ?? legacyIdl.metadata?.address;
    if (!address) {
        throw new Error('Program id missing in `idl.metadata.address` field');
    }
    return {
        accounts: (legacyIdl.accounts || []).map(convertAccount),
        address: address,
        constants: (legacyIdl.constants || []).map(convertConst),
        errors: legacyIdl.errors?.map(convertErrorCode) || [],
        events: legacyIdl.events?.map(convertEvent) || [],
        instructions: legacyIdl.instructions.map(convertInstruction),
        metadata: {
            name: legacyIdl.name,
            version: legacyIdl.version,
        } as IdlMetadata,
        types: [
            ...(legacyIdl.types || []).map(convertTypeDef).filter(filterOutUnsupportedTypeDef),
            ...(legacyIdl.accounts || []).map(convertTypeDef).filter(filterOutUnsupportedTypeDef),
            ...(legacyIdl.events || []).map(convertEventToTypeDef),
        ],
    };
}

/**
 * Filter unsupported typeDefs
 *
 * Case 1:
 * Accounts contain plain discriminators.
 * ```
 * "accounts": [{"name": "SomeZcAccount","discriminator": [56, 72, 82, 194, 210, 35, 17, 191]},
 * ```
 *
 * @param t
 * @returns boolean
 */
function filterOutUnsupportedTypeDef(t?: IdlTypeDef) {
    return t !== undefined;
}

function traverseType(type: IdlType, refs: Set<string>) {
    if (typeof type === 'string') {
        // skip
    } else if ('vec' in type) {
        traverseType(type.vec, refs);
    } else if ('option' in type) {
        traverseType(type.option, refs);
    } else if ('defined' in type) {
        refs.add(type.defined.name);
    } else if ('array' in type) {
        traverseType(type.array[0], refs);
    } else if ('generic' in type) {
        refs.add(type.generic);
    } else if ('coption' in type) {
        traverseType(type.coption, refs);
    }
}

function traverseIdlFields(fields: IdlDefinedFields, refs: Set<string>) {
    fields.forEach(field =>
        typeof field === 'string'
            ? traverseType(field, refs)
            : typeof field === 'object' && 'type' in field
              ? traverseType(field.type, refs)
              : traverseType(field, refs),
    );
}

function traverseTypeDef(type: IdlTypeDefTy, refs: Set<string>) {
    switch (type.kind) {
        case 'struct':
            traverseIdlFields(type.fields ?? [], refs);
            return;
        case 'enum':
            type.variants.forEach(variant => traverseIdlFields(variant.fields ?? [], refs));
            return;
        case 'type':
            traverseType(type.alias, refs);
            return;
    }
}

function getTypeReferences(idl: Idl): Set<string> {
    const refs = new Set<string>();
    idl.constants?.forEach(constant => traverseType(constant.type, refs));
    idl.accounts?.forEach(account => refs.add(account.name));
    idl.instructions?.forEach(instruction => instruction.args.forEach(arg => traverseType(arg.type, refs)));
    idl.events?.forEach(event => refs.add(event.name));

    // Build up recursive type references in breadth-first manner.
    // Very inefficient since we traverse same types multiple times.
    // But it works. Open to contributions that do proper graph traversal
    let prevSize = refs.size;
    let sizeDiff = 1;
    while (sizeDiff > 0) {
        for (const idlType of idl.types ?? []) {
            if (refs.has(idlType.name)) {
                traverseTypeDef(idlType.type, refs);
            }
        }
        sizeDiff = refs.size - prevSize;
        prevSize = refs.size;
    }
    return refs;
}

// Remove types that are not used in definition of instructions, accounts, events, or constants
export function removeUnusedTypes(idl: Idl): Idl {
    const usedElsewhere = getTypeReferences(idl);
    return {
        ...idl,
        types: (idl.types ?? []).filter(type => usedElsewhere.has(type.name)),
    };
}

function getDisc(prefix: string, name: string): number[] {
    const hash = sha256(`${prefix}:${name}`);
    return Array.from(hash.slice(0, 8));
}

function convertInstruction(instruction: LegacyIdlInstruction): IdlInstruction {
    const name = snakeCase(instruction.name);
    return {
        accounts: instruction.accounts.map(convertInstructionAccount),
        args: instruction.args.map(convertField),
        discriminator: getDisc('global', name),
        name,
        ...(instruction.returns ? { returns: convertType(instruction.returns) } : {}),
    };
}

/**
 *
 * @param account
 * @returns
 */
function convertAccount(account: LegacyIdlTypeDefinition): IdlAccount {
    return {
        discriminator: getDisc('account', account.name),
        name: account.name,
    };
}

function convertTypeDef(typeDef: LegacyIdlTypeDefinition): IdlTypeDef {
    return {
        name: typeDef.name,
        type: convertTypeDefTy(typeDef.type),
    };
}

function convertTypeDefTy(type: LegacyIdlTypeDefinitionTy): IdlTypeDef['type'] {
    switch (type.kind) {
        case 'struct':
            return {
                fields: type.fields.map(convertField),
                kind: 'struct',
            };
        case 'enum':
            return {
                kind: 'enum',
                variants: type.variants.map(convertEnumVariant),
            };
        case 'alias':
            return {
                alias: convertType(type.value),
                kind: 'type',
            };
    }
}

function convertField(field: LegacyIdlField): IdlField {
    return {
        name: snakeCase(field.name),
        type: convertType(field.type),
    };
}

function convertEnumVariant(variant: LegacyIdlEnumVariant): IdlEnumVariant {
    return {
        ...(variant.fields ? { fields: convertEnumFields(variant.fields) } : {}),
        name: variant.name,
    };
}

function convertEnumFields(fields: LegacyEnumFields): IdlDefinedFields {
    if (Array.isArray(fields) && fields.length > 0 && typeof fields[0] === 'object' && 'type' in fields[0]) {
        return (fields as LegacyIdlField[]).map(convertField) as IdlField[];
    } else {
        return (fields as LegacyIdlType[]).map(type => convertType(type)) as IdlType[];
    }
}

function convertEvent(event: LegacyIdlEvent): IdlEvent {
    return {
        discriminator: getDisc('event', event.name),
        name: event.name,
    };
}

function convertErrorCode(error: LegacyIdlErrorCode): IdlErrorCode {
    return {
        code: error.code,
        ...(error.msg !== undefined ? { msg: error.msg } : {}),
        name: error.name,
    };
}

function convertConst(constant: LegacyIdlConst): IdlConst {
    return {
        name: constant.name,
        type: convertType(constant.type),
        value: constant.value,
    };
}

function convertInstructionAccount(account: LegacyIdlAccountItem): IdlInstructionAccountItem {
    if ('accounts' in account) {
        return convertInstructionAccounts(account);
    } else {
        return {
            docs: account.docs || [],
            name: snakeCase(account.name),
            optional: account.isOptional || false,
            ...(account.pda ? { pda: convertPda(account.pda) } : {}),
            relations: account.relations || [],
            signer: account.isSigner || false,
            writable: account.isMut || false,
        };
    }
}

function convertInstructionAccounts(accounts: LegacyIdlAccounts): IdlInstructionAccounts {
    return {
        accounts: accounts.accounts.map(convertInstructionAccount),
        name: snakeCase(accounts.name),
    };
}

function convertPda(pda: LegacyIdlPda): { seeds: any[]; programId?: any } {
    return {
        ...(pda.programId ? { programId: convertSeed(pda.programId) } : {}),
        seeds: pda.seeds.map(convertSeed),
    };
}

function convertSeed(seed: LegacyIdlSeed): any {
    switch (seed.kind) {
        case 'const':
            return { kind: 'const', type: convertType(seed.type), value: seed.value };
        case 'arg':
            return { kind: 'arg', path: seed.path, type: convertType(seed.type) };
        case 'account':
            return {
                ...(seed.account ? { account: seed.account } : {}),
                kind: 'account',
                path: seed.path,
                type: convertType(seed.type),
            };
    }
}

function convertEventToTypeDef(event: LegacyIdlEvent): IdlTypeDef {
    return {
        name: event.name,
        type: {
            fields: event.fields.map(field => ({
                name: snakeCase(field.name),
                type: convertType(field.type),
            })),
            kind: 'struct',
        },
    };
}

type TupleType = 'string'[] | 'u64'[];

type IdlTupleType = { tuple: TupleType };

type ExtendedLegacyType = LegacyIdlType | IdlTupleType | { option: IdlTupleType };

function convertType(type: ExtendedLegacyType): IdlType {
    if (typeof type === 'string') {
        return type === 'publicKey' ? 'pubkey' : type;
    } else if ('vec' in type) {
        // Check if vec contains a tuple
        if (typeof type.vec === 'object' && 'defined' in type.vec && isLeafTupleU8String(type.vec.defined)) {
            // For vec<(u8, [u8;32])>, use vec<[u8; 33]>
            const tupleStr = type.vec.defined;
            if (tupleStr === '(u8,[u8;32])' || tupleStr === '(u8,[u8,32])') {
                return { vec: { array: ['u8', 33] } };
            }
        }
        return { vec: convertType(type.vec) };
    } else if ('option' in type) {
        return { option: convertType(type.option) };
    } else if ('defined' in type) {
        // Check if defined type is a leaf tuple string like (u8,[u8;N])
        // Convert to [u8; N+1] by recursing into array handler
        if (isLeafTupleU8String(type.defined)) {
            const parsed = parseAnchorType_U8_PathTuple(type.defined);
            const totalLength = 1 + parsed.tuple[1].array[1];
            return convertType({ array: ['u8', totalLength] });
        }
        return { defined: { generics: [], name: type.defined } } as IdlTypeDefined;
    } else if ('array' in type) {
        return { array: [convertType(type.array[0]), type.array[1]] };
    } else if ('generic' in type) {
        return type;
    } else if ('definedWithTypeArgs' in type) {
        return {
            defined: {
                generics: type.definedWithTypeArgs.args.map(convertDefinedTypeArg),
                name: type.definedWithTypeArgs.name,
            },
        } as IdlTypeDefined;
    } else if ('tuple' in type) {
        // Convert homogeneous tuples like [T, T, ...] → { array: [T, N] }
        const parsed = parseHomogeneousTuple(type.tuple);
        if (!parsed) {
            throw new Error(`Unsupported type: ${JSON.stringify(type)}`);
        }
        return convertType(parsed);
    }
    throw new Error(`Unsupported type: ${JSON.stringify(type)}`);
}

function convertDefinedTypeArg(arg: LegacyIdlDefinedTypeArg): any {
    if ('generic' in arg) {
        return { generic: arg.generic };
    } else if ('value' in arg) {
        return { value: arg.value };
    } else if ('type' in arg) {
        return { type: convertType(arg.type) };
    }
    throw new Error(`Unsupported defined type arg: ${JSON.stringify(arg)}`);
}

export type IdlSpec = '0.1.0' | 'legacy' | 'codama';

export function getIdlSpecType(idl: any): IdlSpec {
    if (isCodamaRoot(idl)) return 'codama';
    const spec = idl?.metadata?.spec;
    return typeof spec === 'string' ? (spec as IdlSpec) : 'legacy';
}

export function formatIdl(idl: any, programAddress?: string): Idl {
    const spec = getIdlSpecType(idl);

    switch (spec) {
        case '0.1.0':
            return idl as Idl;
        case 'legacy':
            return removeUnusedTypes(convertLegacyIdl(idl as LegacyIdl, programAddress));
        default:
            throw new Error(`IDL spec not supported: ${spec}`);
    }
}

export { convertLegacyIdl };
export type { LegacyIdlType, TupleType };

/// export part of the internal implementation to preserve existing functionality to display the IDL
export const internalConvertDefinedTypeArg = convertDefinedTypeArg;
export const privateConvertType = convertType;
