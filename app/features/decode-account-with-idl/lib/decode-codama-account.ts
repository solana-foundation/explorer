import { identifyAccountData, parseAccountData } from '@codama/dynamic-parsers';
import type { CodamaIdl } from '@entities/idl';
import { type InstructionArg, parseCodamaArgs } from '@entities/instruction-card';
import type { Account } from '@providers/accounts';

import { Logger } from '@/app/shared/lib/logger';

export type DecodedCodamaAccount = {
    accountName: string;
    args: readonly InstructionArg[];
    programName: string;
};

type AccountBytes = Pick<Account, 'data' | 'owner'>;

/** Whether the IDL declares an account type for these bytes. It reads discriminators only, so a match can still fail to decode. */
export function matchesCodamaAccount(idl: CodamaIdl, account: AccountBytes): boolean {
    return withAccountBytes(account, (bytes, options) => identifyAccountData(idl, bytes, options)) !== undefined;
}

export function decodeCodamaAccount(idl: CodamaIdl, account: AccountBytes): DecodedCodamaAccount | undefined {
    return withAccountBytes(account, (bytes, options) => {
        const parsed = parseAccountData(idl, bytes, options);
        const accountNode = parsed?.path.find(node => node.kind === 'accountNode');
        const programNode = parsed?.path.find(node => node.kind === 'programNode');
        if (!parsed || !accountNode || !programNode) return undefined;
        return {
            accountName: accountNode.name,
            args: parseCodamaArgs(parsed.data, { root: idl, type: accountNode.data }),
            programName: programNode.name,
        };
    });
}

function withAccountBytes<T>(
    { data, owner }: AccountBytes,
    read: (bytes: Uint8Array, options: { programAddress: string }) => T | undefined,
): T | undefined {
    // An IDL with a single account type and no discriminator matches any bytes, even those of an empty account.
    if (!data.raw || data.raw.length === 0) return undefined;
    try {
        return read(data.raw, { programAddress: owner.toBase58() });
    } catch (error) {
        // The IDL is on-chain JSON that its program's authority wrote, so a malformed one is not an Explorer error.
        Logger.debug('[decode-account-with-idl] Failed to read account data with the Codama IDL', { error });
        return undefined;
    }
}
