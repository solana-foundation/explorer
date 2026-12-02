import {
    address,
    argType,
    DecodedInstructionCard,
    type FieldValue,
    type InstructionArg,
    InstructionCardView,
    InstructionFields,
    type InstructionNode,
    type RawInstructionNode,
} from '@entities/instruction-card';
import { fetchTokenInfoFromApi, getTokenInfoSwrKey } from '@entities/token-info';
import { useFetchAccountInfo, useMintAccountInfo, useTokenAccountInfo } from '@providers/accounts';
import { getOwn } from '@shared/lib/object';
import { type AccountMeta, PublicKey } from '@solana/web3.js';
import { capitalizeFirstLetter, normalizeTokenAmount } from '@utils/index';
import { ParsedInfo } from '@validators/index';
import React from 'react';
import { create, is, type Struct } from 'superstruct';
import useSWR from 'swr';

import { useCluster } from '@/app/providers/cluster';
import { toKitAddress } from '@/app/shared/lib/web3js-compat';
import type { Cluster } from '@/app/utils/cluster';
import { TOKEN_IDS } from '@/app/utils/programs';

import { IX_STRUCTS, IX_TITLES, TokenAmountUi, TokenInstructionType } from './types';

type TokenInfo = object;

type TokenDetailsCardProps = {
    node: InstructionNode;
    parsed: unknown;
};

export function TokenDetailsCard({ node, parsed }: TokenDetailsCardProps) {
    const { type: rawType, info } = create(parsed, ParsedInfo);
    const type = create(rawType, TokenInstructionType);
    const title = `${TOKEN_IDS[node.programId.toString()]}: ${getOwn(IX_TITLES, type)}`;
    const struct = getOwn(IX_STRUCTS, type) as Struct<TokenInfo, Record<string, Struct<unknown>>>;

    return (
        <TokenInstructionCard
            node={node}
            title={title}
            info={create(info, struct)}
            stringFields={declaredStringFields(struct)}
        />
    );
}

function TokenInstructionCard({
    node,
    title,
    info,
    stringFields,
}: {
    node: InstructionNode;
    title: string;
    info: TokenInfo;
    stringFields: ReadonlySet<string>;
}) {
    const { mintAddress: infoMintAddress, tokenAddress } = amountAccount(info);
    const tokenInfo = useTokenAccountInfo(tokenAddress);

    const mintAddress = infoMintAddress || tokenInfo?.mint.toBase58();
    const mintInfo = useMintAccountInfo(mintAddress);
    const fetchAccountInfo = useFetchAccountInfo();

    React.useEffect(() => {
        if (tokenAddress && !tokenInfo) {
            fetchAccountInfo(new PublicKey(tokenAddress), 'parsed');
        }
    }, [fetchAccountInfo, tokenAddress]); // eslint-disable-line react-hooks/exhaustive-deps

    React.useEffect(() => {
        if (mintAddress && !mintInfo) {
            fetchAccountInfo(new PublicKey(mintAddress), 'parsed');
        }
    }, [fetchAccountInfo, mintAddress]); // eslint-disable-line react-hooks/exhaustive-deps

    const { cluster, url } = useCluster();
    const { data: tokenDetails } = useSWR(
        mintAddress ? getTokenInfoSwrKey(mintAddress, cluster, url) : null,
        fetchTokenInfo,
    );
    const decimals =
        'tokenAmount' in info && is(info.tokenAmount, TokenAmountUi) ? info.tokenAmount.decimals : mintInfo?.decimals;
    const tokenSymbol = mintAddress && tokenDetails ? tokenDetails.symbol : '';
    const token = mintAddress !== undefined && address('Token', new PublicKey(mintAddress), { tokenLabel: true });

    // The RPC lists no accounts of an instruction it parses, so only a raw instruction has account rows.
    if (hasRaw(node)) {
        const split = splitAccounts(node.raw.keys, infoRows({ format: { kind: 'raw' }, info, stringFields }));
        if (split) {
            return (
                <DecodedInstructionCard
                    node={node}
                    title={title}
                    accountNames={split.accountNames}
                    args={split.args}
                    fields={[token]}
                />
            );
        }
    }
    const rows = infoRows({ format: { decimals, kind: 'ui', tokenSymbol }, info, stringFields });
    return (
        <InstructionCardView node={node} title={title}>
            <InstructionFields
                programId={node.programId}
                fields={[token, ...rows.map(({ name, value }) => ({ ...value, label: capitalizeFirstLetter(name) }))]}
            />
        </InstructionCardView>
    );
}

/** A numeric field also holds a string, so only the declared type marks a field as text. */
function declaredStringFields(struct: Struct<TokenInfo, Record<string, Struct<unknown>>>): ReadonlySet<string> {
    return new Set(
        Object.entries(struct.schema)
            .filter(([, field]) => field.type === 'string')
            .map(([key]) => key),
    );
}

async function fetchTokenInfo([_, address, cluster, url]: ['get-token-info', string, Cluster, string]) {
    return await fetchTokenInfoFromApi(new PublicKey(address), cluster, url);
}

/** An instruction without `amount` needs no mint, so it looks up no account. */
function amountAccount(info: TokenInfo): { mintAddress?: string; tokenAddress?: string } {
    if (!('amount' in info) || info.amount === undefined) return {};
    if ('mint' in info && info.mint instanceof PublicKey) return { mintAddress: info.mint.toBase58() };
    if ('account' in info && info.account instanceof PublicKey) return { tokenAddress: info.account.toBase58() };
    if ('source' in info && info.source instanceof PublicKey) return { tokenAddress: info.source.toBase58() };
    return {};
}

function hasRaw(node: InstructionNode): node is RawInstructionNode {
    return node.raw !== undefined;
}

/**
 * Names each account of the raw instruction after the row that holds its address. The other rows are arguments.
 * Returns `undefined` when two rows hold one address, because the rows do not follow the account order.
 */
function splitAccounts(
    keys: readonly AccountMeta[],
    rows: readonly InfoRow[],
): { accountNames: string[]; args: InfoRow[] } | undefined {
    const addresses = rows.flatMap(({ value }) => (value.kind === 'address' ? [value.address] : []));
    if (new Set(addresses).size < addresses.length) return undefined;

    const args = [...rows];
    const accountNames = keys.map(({ pubkey }) => {
        const row = args.find(({ value }) => value.kind === 'address' && value.address === pubkey.toBase58());
        if (!row) return '';
        args.splice(args.indexOf(row), 1);
        return row.name;
    });
    return { accountNames, args };
}

type InfoRow = Extract<InstructionArg, { kind: 'leaf' }>;

type AmountFormat = { kind: 'raw' } | { kind: 'ui'; decimals: number | undefined; tokenSymbol: string };

function infoRows({
    info,
    format,
    stringFields,
}: {
    info: TokenInfo;
    format: AmountFormat;
    stringFields: ReadonlySet<string>;
}): InfoRow[] {
    return Object.entries(info).flatMap(([key, value]): InfoRow[] => {
        if (value === undefined) return [];
        if (value === null) return [infoRow(key, value, { kind: 'text', value: '(none)' })];
        if (isPublicKeyList(value)) return value.map((pubkey, i) => addressRow(`${key} - #${i + 1}`, pubkey));
        if (key === 'tokenAmount' && is(value, TokenAmountUi)) return tokenAmountRows(value, format);
        if (key === 'feeAmount' && is(value, TokenAmountUi)) return [amountRow(key, value.amount, format)];
        if (value instanceof PublicKey) return [addressRow(key, value)];
        if (key === 'amount' && isNumeric(value)) return [amountRow(key, value, format)];
        if (stringFields.has(key) && typeof value === 'string') return [infoRow(key, value, { kind: 'string', value })];
        if (isNumeric(value)) return [infoRow(key, value, { kind: 'text', value })];
        if (typeof value === 'boolean') return [infoRow(key, value, { kind: 'text', value: String(value) })];
        if (Array.isArray(value) && value.every(isNumeric)) {
            return [infoRow(key, value, { kind: 'preformatted', value })];
        }
        throw new Error(`Token instruction field ${key} of type ${typeof value} has no row format`);
    });
}

function infoRow(name: string, parsed: unknown, value: FieldValue): InfoRow {
    return { kind: 'leaf', name, type: argType(parsed), value };
}

function addressRow(name: string, pubkey: PublicKey): InfoRow {
    const address = toKitAddress(pubkey);
    return infoRow(name, address, { address, kind: 'address' });
}

// The parser joins the `amount` and `decimals` arguments in `tokenAmount`.
function tokenAmountRows({ amount, decimals }: TokenAmountUi, format: AmountFormat): InfoRow[] {
    if (format.kind === 'ui') return [amountRow('amount', amount, format)];
    return [amountRow('amount', amount, format), infoRow('decimals', decimals, { kind: 'text', value: decimals })];
}

function amountRow(name: string, value: string | number, format: AmountFormat): InfoRow {
    const raw = value as number | Intl.StringNumericLiteral;
    if (format.kind === 'raw') {
        return infoRow(name, value, { kind: 'text', value: new Intl.NumberFormat('en-US').format(raw) });
    }
    const { decimals, tokenSymbol } = format;
    const amount =
        decimals === undefined
            ? new Intl.NumberFormat('en-US').format(raw)
            : new Intl.NumberFormat('en-US', {
                  maximumFractionDigits: decimals,
                  minimumFractionDigits: decimals,
              }).format(normalizeTokenAmount(value, decimals));

    return infoRow(decimals === undefined ? `${name} (raw)` : name, value, {
        kind: 'text',
        value: tokenSymbol ? `${amount} ${tokenSymbol}` : amount,
    });
}

function isPublicKeyList(value: unknown): value is PublicKey[] {
    return Array.isArray(value) && value.every(item => item instanceof PublicKey);
}

function isNumeric(value: unknown): value is string | number {
    return typeof value === 'string' || typeof value === 'number';
}
