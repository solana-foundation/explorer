import {
    type AccountLookupMeta,
    type AccountMeta,
    AccountRole,
    type Address,
    appendTransactionMessageInstruction,
    blockhash,
    type CompiledTransactionMessageWithLifetime,
    compileTransactionMessage,
    createTransactionMessage,
    decompileTransactionMessage,
    isSignerRole,
    isWritableRole,
    type LegacyCompiledTransactionMessage,
    pipe,
    setTransactionMessageFeePayer,
    setTransactionMessageLifetimeUsingBlockhash,
    type TransactionVersion as KitTransactionVersion,
    type V0CompiledTransactionMessage,
} from '@solana/kit';
import { assert, describe, expect, expectTypeOf, it, vi } from 'vitest';

import type { InspectorLogger } from '../../logger.js';
import { gen } from '../../__tests__/gen.js';
import type { ResolvedAccount, TransactionPayloadContext } from '../types.js';
import { normalizeTransactionProbe } from '../normalizer.js';

const INSTRUCTION_DATA = '3Bxs';

function logger(): InspectorLogger {
    return { debug: vi.fn(), error: vi.fn(), info: vi.fn(), warn: vi.fn() };
}

function toResolvedAccount(meta: AccountLookupMeta | AccountMeta): ResolvedAccount {
    return {
        address: meta.address,
        signer: isSignerRole(meta.role),
        writable: isWritableRole(meta.role),
        ...('lookupTableAddress' in meta
            ? { lookupTableAddress: meta.lookupTableAddress, source: 'lookupTable' }
            : { source: 'static' }),
    };
}

function instructionAccounts(message: {
    instructions: readonly { accounts?: readonly (AccountLookupMeta | AccountMeta)[] }[];
}): readonly (AccountLookupMeta | AccountMeta)[] {
    const [instruction] = message.instructions;
    assert.isDefined(instruction);
    return instruction.accounts ?? [];
}

function normalize(envelope: Record<string, unknown>): TransactionPayloadContext {
    const context = normalizeTransactionProbe('sig', envelope as never, null, logger());
    if (context === null) {
        throw new Error('expected a normalized transaction context');
    }
    return context;
}

// @explorer/parsers/transaction takes static roles from kit but mirrors the lookup table ordering, because kit
// keeps getAddressLookupMetas internal. These suites derive their expectations from kit's public
// decompileTransactionMessage, an independent oracle that a wrong resolver refactor cannot co-update.
//
// The v0 json envelope flattens loaded addresses writable-first across lookups, in lookup order.
describe('legacy account resolution against kit decompileTransactionMessage', () => {
    it('should classify static keys exactly as kit derives roles from the compiled header', () => {
        const staticAccounts = [gen.address(1), gen.address(2), gen.address(3), gen.address(4)];
        const lifetimeToken = gen.address(9);
        const compiled: CompiledTransactionMessageWithLifetime & LegacyCompiledTransactionMessage = {
            header: { numReadonlyNonSignerAccounts: 1, numReadonlySignerAccounts: 1, numSignerAccounts: 2 },
            instructions: [{ accountIndices: [0, 1, 2, 3], programAddressIndex: 3 }],
            lifetimeToken,
            staticAccounts,
            version: 'legacy',
        };

        const kitAccounts = instructionAccounts(decompileTransactionMessage(compiled));
        const context = normalize({
            blockTime: null,
            meta: null,
            slot: 1,
            transaction: {
                message: {
                    accountKeys: staticAccounts,
                    header: {
                        numReadonlySignedAccounts: 1,
                        numReadonlyUnsignedAccounts: 1,
                        numRequiredSignatures: 2,
                    },
                    instructions: [{ accounts: [0, 1, 2, 3], data: INSTRUCTION_DATA, programIdIndex: 3 }],
                    recentBlockhash: lifetimeToken,
                },
            },
            version: 'legacy',
        });

        expect(kitAccounts).toHaveLength(staticAccounts.length);
        expect(context.accountKeys).toEqual(kitAccounts.map(meta => meta.address));
        expect(context.resolvedAccounts).toEqual(kitAccounts.map(toResolvedAccount));
    });
});

describe('v0 account resolution against kit decompileTransactionMessage', () => {
    it('should order and attribute v0 lookup table addresses exactly as kit decompiles them', () => {
        const staticAccounts = [gen.address(1), gen.address(2), gen.address(3)];
        const lifetimeToken = gen.address(9);
        const lookupTableA = gen.address(10);
        const lookupTableB = gen.address(11);
        const tableAContents: [Address, Address, Address] = [gen.address(21), gen.address(22), gen.address(23)];
        const tableBContents: [Address, Address, Address] = [gen.address(31), gen.address(32), gen.address(33)];
        const compiled: CompiledTransactionMessageWithLifetime & V0CompiledTransactionMessage = {
            addressTableLookups: [
                { lookupTableAddress: lookupTableA, readonlyIndexes: [1], writableIndexes: [0, 2] },
                { lookupTableAddress: lookupTableB, readonlyIndexes: [0, 2], writableIndexes: [1] },
            ],
            header: { numReadonlyNonSignerAccounts: 1, numReadonlySignerAccounts: 0, numSignerAccounts: 1 },
            instructions: [{ accountIndices: [0, 1, 2, 3, 4, 5, 6, 7, 8], programAddressIndex: 2 }],
            lifetimeToken,
            staticAccounts,
            version: 0,
        };

        const kitAccounts = instructionAccounts(
            decompileTransactionMessage(compiled, {
                addressesByLookupTableAddress: {
                    [lookupTableA]: tableAContents,
                    [lookupTableB]: tableBContents,
                },
            }),
        );
        const context = normalize({
            blockTime: null,
            meta: {
                err: null,
                fee: 0,
                loadedAddresses: {
                    readonly: [tableAContents[1], tableBContents[0], tableBContents[2]],
                    writable: [tableAContents[0], tableAContents[2], tableBContents[1]],
                },
            },
            slot: 1,
            transaction: {
                message: {
                    accountKeys: staticAccounts,
                    addressTableLookups: [
                        { accountKey: lookupTableA, readonlyIndexes: [1], writableIndexes: [0, 2] },
                        { accountKey: lookupTableB, readonlyIndexes: [0, 2], writableIndexes: [1] },
                    ],
                    header: {
                        numReadonlySignedAccounts: 0,
                        numReadonlyUnsignedAccounts: 1,
                        numRequiredSignatures: 1,
                    },
                    instructions: [
                        { accounts: [0, 1, 2, 3, 4, 5, 6, 7, 8], data: INSTRUCTION_DATA, programIdIndex: 2 },
                    ],
                    recentBlockhash: lifetimeToken,
                },
            },
            version: 0,
        });

        expect(kitAccounts).toHaveLength(9);
        expect(context.accountKeys).toEqual(kitAccounts.map(meta => meta.address));
        expect(context.resolvedAccounts).toEqual(kitAccounts.map(toResolvedAccount));
    });
});

describe('v1 account resolution against kit decompileTransactionMessage', () => {
    it('should resolve only v1 static keys, as kit does, even when the RPC reports loaded addresses', () => {
        const feePayer = gen.address(1);
        const lifetimeToken = gen.address(9);
        const compiled = compileTransactionMessage(
            pipe(
                createTransactionMessage({ version: 1 }),
                m => setTransactionMessageFeePayer(feePayer, m),
                m =>
                    setTransactionMessageLifetimeUsingBlockhash(
                        { blockhash: blockhash(lifetimeToken), lastValidBlockHeight: 0n },
                        m,
                    ),
                m =>
                    appendTransactionMessageInstruction(
                        {
                            accounts: [
                                { address: feePayer, role: AccountRole.WRITABLE_SIGNER },
                                { address: gen.address(2), role: AccountRole.READONLY_SIGNER },
                                { address: gen.address(3), role: AccountRole.WRITABLE },
                                { address: gen.address(4), role: AccountRole.READONLY },
                            ],
                            programAddress: gen.address(4),
                        },
                        m,
                    ),
            ),
        );

        const kitAccounts = instructionAccounts(decompileTransactionMessage(compiled));
        const [instructionHeader] = compiled.instructionHeaders;
        const [instructionPayload] = compiled.instructionPayloads;
        assert.isDefined(instructionHeader);
        assert.isDefined(instructionPayload);
        const context = normalize({
            blockTime: null,
            meta: {
                err: null,
                fee: 0,
                loadedAddresses: { readonly: [gen.address(51)], writable: [gen.address(52)] },
            },
            slot: 1,
            transaction: {
                message: {
                    accountKeys: compiled.staticAccounts,
                    header: {
                        numReadonlySignedAccounts: compiled.header.numReadonlySignerAccounts,
                        numReadonlyUnsignedAccounts: compiled.header.numReadonlyNonSignerAccounts,
                        numRequiredSignatures: compiled.header.numSignerAccounts,
                    },
                    instructions: [
                        {
                            accounts: [...instructionPayload.instructionAccountIndices],
                            data: INSTRUCTION_DATA,
                            programIdIndex: instructionHeader.programAccountIndex,
                        },
                    ],
                    recentBlockhash: lifetimeToken,
                    transactionConfig: {
                        computeUnitLimit: null,
                        heapSize: null,
                        loadedAccountsDataSizeLimit: null,
                        priorityFee: null,
                    },
                },
            },
            version: 1,
        });

        expect(context.version).toBe(1);
        expect(kitAccounts).toHaveLength(compiled.staticAccounts.length);
        expect(context.accountKeys).toEqual(kitAccounts.map(meta => meta.address));
        expect(context.resolvedAccounts).toEqual(kitAccounts.map(toResolvedAccount));
    });
});

describe('transaction version vocabulary pinned to kit', () => {
    it('should report only versions kit recognizes and the v2 that the parser decodes', () => {
        expectTypeOf<Exclude<TransactionPayloadContext['version'], null>>().toExtend<KitTransactionVersion | 2>();
    });

    it('should pin the kit version vocabulary to legacy, 0 and 1', () => {
        // Fails when kit widens its version union. Re-decide the rejection in normalizeVersion then.
        expectTypeOf<KitTransactionVersion>().toEqualTypeOf<'legacy' | 0 | 1>();
    });
});
