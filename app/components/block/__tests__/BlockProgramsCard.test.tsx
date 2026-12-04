import { gen } from '@__fixtures__/gen';
import { compileV0TransactionMessage } from '@__fixtures__/transaction-message';
import type { BlockData } from '@entities/block-data';
import { makeBlock } from '@entities/block-data/__fixtures__/block-builders';
import { fromCompiledMessage } from '@explorer/parsers/transaction';
import { AccountRole, type Address, address, type Base58EncodedBytes, lamports } from '@solana/kit';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@components/common/Address', () => ({
    Address: ({ address }: { address: Address }) => <span>{address}</span>,
}));

import { BlockProgramsCard } from '../BlockProgramsCard';

const FEE_PAYER = address(gen.address(1));
const OUTER_PROGRAM = address(gen.address(2));
const LOOKUP_TABLE = address(gen.address(3));
const LOADED_PROGRAM = address(gen.address(4));
const LOADED_PROGRAM_INDEX = 2;

describe('BlockProgramsCard', () => {
    it('should count an inner instruction program loaded from a lookup table', () => {
        render(<BlockProgramsCard block={makeBlockWithLookupTableProgram()} />);

        expect(screen.getAllByText(LOADED_PROGRAM).length).toBeGreaterThan(0);
        expect(readKeyValue('Unique Programs')).toBe('2');
        expect(readKeyValue('Total Instructions')).toBe('3');
    });
});

function readKeyValue(label: string): string | null | undefined {
    return screen.getByText(label).nextElementSibling?.textContent;
}

function makeBlockWithLookupTableProgram(): BlockData {
    const message = compileV0TransactionMessage(FEE_PAYER, {
        accounts: [
            { address: LOADED_PROGRAM, addressIndex: 0, lookupTableAddress: LOOKUP_TABLE, role: AccountRole.READONLY },
        ],
        data: new Uint8Array([1]),
        programAddress: OUTER_PROGRAM,
    });
    const innerInstruction = { accounts: [], data: '' as Base58EncodedBytes, programIdIndex: LOADED_PROGRAM_INDEX };

    return makeBlock([
        {
            index: 0,
            meta: {
                err: null,
                fee: lamports(5_000n),
                innerInstructions: [{ index: 0, instructions: [innerInstruction, innerInstruction] }],
                logMessages: [],
            },
            parsedTransaction: fromCompiledMessage(message, {
                loadedAddresses: { readonly: [LOADED_PROGRAM], writable: [] },
                signatures: [gen.signature(1)],
            }),
        },
    ]);
}
