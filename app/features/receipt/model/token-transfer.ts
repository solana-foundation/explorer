import { parseTokenAmount, type TokenAmount } from '@entities/token-amount';
import type { TokenInfo } from '@entities/token-info';
import type { TransactionWithMeta } from '@entities/transaction-data';
import {
    collectTransferInstructions,
    isTokenTransferInstruction,
    type LocatedInstruction,
    type TokenTransferInstruction,
    type TokenTransferParsed,
} from '@entities/transfer-instruction';
import { validate } from 'superstruct';

import { Logger } from '@/app/shared/lib/logger';

import { extractMemoFromTransaction } from './memo';
import { TokenTransferPayload } from './schemas';
import { type ReceiptToken, type Transfer } from './types';

type MultisigTransferInfo = {
    multisigAuthority: string;
};

function isMultisigTransfer(info: Record<string, unknown>): info is MultisigTransferInfo {
    return 'multisigAuthority' in info && typeof info.multisigAuthority === 'string';
}

export type TokenReceiptOutcome =
    { kind: 'ok'; receipt: ReceiptToken } | { kind: 'rejected'; reason: 'mixed-mint' } | { kind: 'not-applicable' };

export type GetTokenInfo = (mint: string) => Promise<TokenInfo | undefined>;

export async function createTokenTransferReceipt(
    transaction: TransactionWithMeta,
    getTokenInfo: GetTokenInfo,
): Promise<TokenReceiptOutcome> {
    const located = getTokenTransferInstructions(transaction);
    if (located.length === 0) return { kind: 'not-applicable' };

    const primary = located[0];
    const raw = extractTokenTransferPayload(transaction, primary.instruction);

    const [err, validated] = validate(raw, TokenTransferPayload, { coerce: true });
    if (err) {
        Logger.error(err, { innerIndex: primary.innerIndex, topLevelIndex: primary.topLevelIndex });
        return { kind: 'not-applicable' };
    }

    let transfers: Transfer<TokenAmount>[] | undefined;
    let total = validated.total;

    if (located.length > 1) {
        const built = buildTokenTransfers(transaction, located, validated);
        if (built.kind !== 'ok') return built;
        transfers = built.transfers;
        total = built.total;
    }

    const tokenInfo = await getTokenInfo(validated.mint);
    return {
        kind: 'ok',
        receipt: {
            ...validated,
            logoURI: tokenInfo?.logoURI ?? undefined,
            memo: raw.memo,
            symbol: tokenInfo?.symbol,
            total,
            transfers,
            type: 'token',
        },
    };
}

function getTokenTransferInstructions(
    transaction: TransactionWithMeta,
): LocatedInstruction<TokenTransferInstruction>[] {
    return collectTransferInstructions(transaction, isTokenTransferInstruction);
}

type BuildTokenTransfersResult =
    | { kind: 'ok'; transfers: Transfer<TokenAmount>[] | undefined; total: TokenAmount }
    | { kind: 'rejected'; reason: 'mixed-mint' }
    | { kind: 'not-applicable' };

// Sums the raw amounts. Every instruction that passes the mint check shares the decimals of `primary`.
function buildTokenTransfers(
    transaction: TransactionWithMeta,
    located: LocatedInstruction<TokenTransferInstruction>[],
    primary: Transfer<TokenAmount> & { mint: string },
): BuildTokenTransfersResult {
    const transfers: Transfer<TokenAmount>[] = [
        { receiver: primary.receiver, sender: primary.sender, total: primary.total },
    ];
    let totalRaw = primary.total.amount;

    for (const { instruction, innerIndex, topLevelIndex } of located.slice(1)) {
        const payload = extractTokenTransferPayload(transaction, instruction);
        const [err, v] = validate(payload, TokenTransferPayload, { coerce: true });
        if (err) {
            Logger.error(err, { innerIndex, topLevelIndex });
            return { kind: 'not-applicable' };
        }
        // Mixed-mint receipts are out of scope: a single total only makes sense for one mint.
        if (v.mint !== primary.mint) return { kind: 'rejected', reason: 'mixed-mint' };

        totalRaw += v.total.amount;
        transfers.push({ receiver: v.receiver, sender: v.sender, total: v.total });
    }

    return {
        kind: 'ok',
        total: { amount: totalRaw, decimals: primary.total.decimals },
        transfers: transfers.length >= 2 ? transfers : undefined,
    };
}

function extractTokenAmount(parsed: TokenTransferParsed, transaction: TransactionWithMeta): TokenAmount | undefined {
    if (parsed.type === 'transferChecked' || parsed.type === 'transfer2') {
        const tokenAmount = parsed.info.tokenAmount;
        if (!tokenAmount?.amount || tokenAmount.decimals === undefined) return undefined;
        return parseTokenAmount(tokenAmount.amount, tokenAmount.decimals);
    }
    if (!parsed.info.amount) return undefined;
    const decimals = getTokenDecimals(transaction, (parsed.info.destination || parsed.info.source)?.toString());
    if (decimals === undefined) return undefined;
    return parseTokenAmount(parsed.info.amount, decimals);
}

function extractTokenTransferPayload(transaction: TransactionWithMeta, instruction: TokenTransferInstruction) {
    const parsed = instruction.parsed;
    return {
        date: transaction.blockTime ?? undefined,
        fee: transaction.meta?.fee,
        memo: extractMemoFromTransaction(transaction),
        mint: extractTokenMint(transaction, parsed),
        receiver: extractTokenReceiver(transaction, parsed.info.destination?.toString()),
        sender: extractTokenSender(parsed.info),
        total: extractTokenAmount(parsed, transaction),
    };
}

function extractTokenSender(info: TokenTransferParsed['info']): string | undefined {
    if (isMultisigTransfer(info)) {
        return info.multisigAuthority;
    }
    return info.authority;
}

function extractTokenMint(transaction: TransactionWithMeta, parsed: TokenTransferParsed): string | undefined {
    if ('mint' in parsed.info) {
        return parsed.info.mint?.toString();
    }
    const destinationTokenAccount = parsed.info.destination?.toString();

    const accountIndex = transaction.transaction.message.accountKeys.findIndex(
        account => account.pubkey.toString() === destinationTokenAccount,
    );

    const tokenBalance = transaction.meta?.postTokenBalances?.find(balance => balance.accountIndex === accountIndex);

    return tokenBalance?.mint;
}

function extractTokenReceiver(
    transaction: TransactionWithMeta,
    destinationTokenAccount: string | undefined,
): string | undefined {
    if (!destinationTokenAccount) {
        return undefined;
    }

    const accountIndex = transaction.transaction.message.accountKeys.findIndex(
        account => account.pubkey.toString() === destinationTokenAccount,
    );

    const tokenBalance = transaction.meta?.postTokenBalances?.find(balance => balance.accountIndex === accountIndex);

    return tokenBalance?.owner;
}

function getTokenDecimals(transaction: TransactionWithMeta, tokenAccount: string | undefined): number | undefined {
    if (!tokenAccount) {
        return undefined;
    }
    const accountIndex = transaction.transaction.message.accountKeys.findIndex(
        account => account.pubkey.toString() === tokenAccount,
    );

    const tokenBalance = transaction.meta?.postTokenBalances?.find(balance => balance.accountIndex === accountIndex);

    return tokenBalance?.tokenAmount.decimals;
}
