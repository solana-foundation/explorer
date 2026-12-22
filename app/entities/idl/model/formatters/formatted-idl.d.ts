import type { Idl } from '@coral-xyz/anchor';
import type { IdlType } from '@coral-xyz/anchor/dist/cjs/idl';

// renderable idl for ui
export type FormattedIdl = {
    instructions?: InstructionData[] | undefined;
    accounts?: AccountData[] | undefined;
    types?: TypeData[] | undefined;
    errors?: ErrorData[] | undefined;
    constants?: ConstantData[] | undefined;
    events?: EventData[] | undefined;
    pdas?: PdaData[] | undefined;
};

export type InstructionData = {
    docs: string[];
    name: string;
    accounts: Array<InstructionAccountData | NestedInstructionAccountsData>;
    args: ArgField[];
};

export type NestedInstructionAccountsData = {
    name: string;
    accounts: InstructionAccountData[];
};

export type InstructionAccountData = {
    docs: string[];
    name: string;
    writable?: boolean;
    signer?: boolean;
    optional?: boolean | undefined;
    pda?: boolean;
};

export type ErrorData = {
    code: string;
    name: string;
    message: string;
};

export type ConstantData = {
    docs: string[];
    name: string;
    type: string;
    value: string;
};

type TypeData = {
    docs: string[];
    name: string;
    fieldType: FieldType | null; // struct, enum, type, or unknown
};

type AccountData = TypeData;
type EventData = TypeData;

export type PdaData = {
    docs: string[];
    name: string;
    seeds: FieldType[]; // most likely array of types, e.g seed (TypeField: bytes) + pubkey (Typefield: publicKey)
};

export type ArgField = {
    docs: string[];
    name: string;
    type: string; // type of the field, e.g. "u64", "string", "publicKey", etc.
    rawType?: IdlType; // original IDL type for programmatic access
};

export type StructField = {
    name?: string;
    docs?: string[];
    type: string; // type of the field, e.g. "u64", "string", "publicKey", etc.
};

export type StructFieldType = {
    kind: 'struct';
    docs?: string[];
    fields?: Array<StructField>;
};

export type EnumFieldType = {
    kind: 'enum';
    docs?: string[];
    variants: string[];
};

export type TypeFieldType = {
    kind: 'type';
    docs?: string[];
    name?: string;
    type: string;
};

export type UnknownFieldType = {
    kind: 'unknown';
    docs?: string[] | undefined;
    name?: string | undefined;
    type: string;
};

export type FieldType = StructFieldType | EnumFieldType | TypeFieldType | UnknownFieldType;

export type IdlFormatter = (idl: any, programAddress?: string) => Idl;
