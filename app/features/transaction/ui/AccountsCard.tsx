'use client';

import { Address } from '@components/common/Address';
import { BalanceDelta } from '@components/common/BalanceDelta';
import { ErrorCard } from '@components/common/ErrorCard';
import { SolBalance } from '@components/common/SolBalance';
import { Button } from '@components/shared/ui/button';
import { cn } from '@components/shared/utils';
import { useAccountSizes } from '@entities/account';
import type { TransactionAccount, TypedSignature } from '@explorer/parsers/transaction';
import { useTransactionDetails } from '@providers/transactions';
import { useRawTransactionDetails } from '@providers/transactions/raw';
import { invariant } from '@shared/lib/invariant';
import type { SignatureProps } from '@utils/index';
import { BigNumber } from 'bignumber.js';
import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown } from 'react-feather';

import { useBreakpoint } from '@/app/shared/lib/use-breakpoint';
import { toKitAddress } from '@/app/shared/lib/web3js-compat';
import { DataListCard, DataListRow } from '@/app/shared/ui/DataListCard';
import { ROW_PADDING } from '@/app/shared/ui/spacing';

import { toTransactionAccount } from '../lib/transaction-account';
import { AccountBadges } from './AccountBadges';
import { AccountDetailDrawer } from './AccountDetailDrawer';
import { AccountExpandedContent } from './AccountExpandedContent';
import { SignerSignatureDetails } from './SignerSignatureDetails';

type TransactionAccountRowProps = {
    account: TransactionAccount;
    index: number;
    isDesktop: boolean;
    isProgram: boolean;
    post: number;
    pre: number;
    typedSignature: TypedSignature | undefined;
};

// Mounted expanded content re-renders on every accounts provider update, so a row mounts it on first
// open.
type DetailsState = 'closed' | 'open' | 'unmounted';

const TransactionAccountRow = React.memo(function TransactionAccountRow({
    account,
    index,
    isDesktop,
    isProgram,
    post,
    pre,
    typedSignature,
}: TransactionAccountRowProps) {
    const [expandedState, setExpandedState] = useState<DetailsState>('unmounted');
    const expanded = expandedState === 'open';
    const [drawerOpen, setDrawerOpen] = useState(false);
    // Mount the mobile drawer only once the row is first tapped — otherwise every account row mounts a
    // closed drawer up front.
    const [drawerMounted, setDrawerMounted] = useState(false);

    // If the viewport crosses to desktop while the drawer is open, close it gracefully (Radix runs its
    // exit animation + scroll-lock/focus teardown) instead of the render gate unmounting it abruptly.
    useEffect(() => {
        if (isDesktop) setDrawerOpen(false);
    }, [isDesktop]);

    const { address } = account;
    const delta = new BigNumber(post).minus(new BigNumber(pre));

    const toggleExpanded = () => setExpandedState(state => (state === 'open' ? 'closed' : 'open'));

    const handleRowClick = () => {
        if (isDesktop) {
            toggleExpanded();
        } else {
            setDrawerMounted(true);
            setDrawerOpen(true);
        }
    };

    return (
        <>
            <DataListRow>
                <div
                    className={cn('flex min-h-9 cursor-pointer items-start gap-3 text-sm', ROW_PADDING)}
                    onClick={handleRowClick}
                >
                    <div className="shrink-0 text-outer-space-300">{index + 1}</div>
                    <div className="min-w-0 flex-1">
                        <div className="min-w-0" onClick={e => isDesktop && e.stopPropagation()}>
                            <Address
                                className={!isDesktop ? 'text-[#33a382]' : ''}
                                address={address}
                                link={isDesktop}
                                fetchTokenLabelInfo
                                noNicknameEditing={!isDesktop}
                                noCopy={!isDesktop}
                            />
                        </div>
                        <span className="mb-0.5 mt-1 inline-flex flex-wrap gap-1 empty:hidden">
                            <AccountBadges
                                index={index}
                                account={account}
                                isProgram={isProgram}
                                signatureScheme={typedSignature?.scheme}
                            />
                        </span>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-0.5 whitespace-nowrap text-right">
                        <BalanceDelta delta={delta} isSol />
                        <SolBalance lamports={post} />
                    </div>

                    <div className="hidden shrink-0 items-center lg:flex landscape:flex">
                        <Button
                            aria-expanded={expanded}
                            aria-label={expanded ? 'Collapse account details' : 'Expand account details'}
                            className="!h-5 !w-5 [&_svg]:size-4"
                            onClick={e => {
                                e.stopPropagation();
                                toggleExpanded();
                            }}
                            size="icon"
                            variant="ghost"
                        >
                            <ChevronDown
                                size={16}
                                className={cn(
                                    'text-outer-space-300 transition-transform duration-200 ease-in-out',
                                    expanded ? 'rotate-180' : 'rotate-0',
                                )}
                            />
                        </Button>
                    </div>
                </div>

                {/* Desktop-only animated reveal; the shared flat layout stacks the KeyValue detail rows. */}
                <div
                    className={cn(
                        'hidden lg:grid landscape:grid',
                        'transition-[grid-template-rows,opacity] duration-200 ease-in-out',
                        expanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0',
                    )}
                >
                    <div className="min-h-0 overflow-hidden">
                        {expandedState !== 'unmounted' && (
                            <>
                                {typedSignature && <SignerSignatureDetails typedSignature={typedSignature} />}
                                <AccountExpandedContent flat address={address} enabled={expanded} />
                            </>
                        )}
                    </div>
                </div>
            </DataListRow>

            {drawerMounted && (
                <AccountDetailDrawer
                    account={account}
                    index={index}
                    isProgram={isProgram}
                    onOpenChange={setDrawerOpen}
                    open={drawerOpen}
                    typedSignature={typedSignature}
                />
            )}
        </>
    );
});

export function AccountsCard({ signature }: SignatureProps) {
    const details = useTransactionDetails(signature);
    // Cache read only: the jsonParsed details carry no signature scheme, the raw wire signatures do.
    // Only v2 signers can use a scheme other than Ed25519, so older versions show no scheme.
    const parsedRawTransaction = useRawTransactionDetails(signature)?.data?.raw?.parsedTransaction;
    const typedSignatures = parsedRawTransaction?.version === 2 ? parsedRawTransaction.signatures : undefined;
    // One breakpoint subscription for the whole card — rows read `isDesktop` as a prop instead of each
    // registering its own matchMedia listeners.
    const { isLandscape, isLg } = useBreakpoint();
    const isDesktop = isLg || isLandscape;

    const transactionWithMeta = details?.data?.transactionWithMeta;
    const message = transactionWithMeta?.transaction.message;
    const meta = transactionWithMeta?.meta;

    const { accounts, programAddresses } = useMemo(
        () => ({
            accounts: message?.accountKeys.map(toTransactionAccount) ?? [],
            programAddresses: new Set(message?.instructions.map(({ programId }) => toKitAddress(programId))),
        }),
        [message],
    );
    const addresses = useMemo(() => accounts.map(({ address }) => address), [accounts]);

    const sizes = useAccountSizes(addresses);

    const totalAccountSize = useMemo(
        () =>
            addresses.every(address => sizes.has(address))
                ? Array.from(sizes.values()).reduce((total, size) => total + size, 0)
                : undefined,
        [addresses, sizes],
    );

    if (!transactionWithMeta) {
        return null;
    }

    if (!meta || !message) {
        return <ErrorCard text="Transaction metadata is missing" />;
    }

    const accountRows = accounts.map((account, index) => {
        const post = meta.postBalances.at(index);
        const pre = meta.preBalances.at(index);
        invariant(post !== undefined && pre !== undefined, `balance index ${index} out of range`);
        return (
            <TransactionAccountRow
                key={account.address}
                account={account}
                index={index}
                isDesktop={isDesktop}
                isProgram={programAddresses.has(account.address)}
                post={post}
                pre={pre}
                // Wire signatures sit in signer order, so `signatures[i]` belongs to `accountKeys[i]`.
                typedSignature={account.signer ? typedSignatures?.at(index) : undefined}
            />
        );
    });

    const footer = totalAccountSize !== undefined && totalAccountSize > 0 && (
        <div className={cn('text-sm text-outer-space-300', ROW_PADDING)}>
            <div className="flex flex-col">
                <div className="flex items-baseline gap-2">
                    <span>Total Account Size:</span>
                    <span className="text-white">{totalAccountSize.toLocaleString('en-US')} bytes</span>
                </div>
                <span className="text-xs">
                    Current data. This data may have been different at the time of the transaction.
                </span>
            </div>
        </div>
    );

    return (
        <DataListCard id="accounts" title="Accounts &amp; SOL balance" className="mb-6" footer={footer}>
            {accountRows}
        </DataListCard>
    );
}
