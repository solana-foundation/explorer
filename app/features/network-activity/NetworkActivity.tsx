'use client';

import { getRpc, useBuildClusterPath, useCluster } from '@entities/cluster';
import { MAX_PARSED_TRANSACTION_VERSION } from '@explorer/parsers/transaction';
import type { MAX_SUPPORTED_TRANSACTION_VERSION, Slot } from '@solana/kit';
import Link from 'next/link';
import { type ReactNode, useEffect, useState } from 'react';
import { Activity, ArrowRight, Grid } from 'react-feather';

type BlockRow = {
    count: number;
    leader?: string | undefined;
    signatures: readonly string[];
    slot: bigint;
};

type TransactionRow = {
    signature: string;
    slot: bigint;
};

const BLOCK_COUNT = 5;
const POLL_MS = 15_000;
const SIGNATURE_COUNT = 5;

export function NetworkActivity() {
    const { connectableUrl: url } = useCluster();

    if (!url) return undefined;

    return <Feed key={url} url={url} />;
}

function Feed({ url }: { url: string }) {
    const buildClusterPath = useBuildClusterPath();
    const [blocks, setBlocks] = useState<BlockRow[]>([]);
    const [failed, setFailed] = useState(false);
    const [loaded, setLoaded] = useState(false);

    useEffect(() => {
        const controller = new AbortController();
        let initialized = false;
        let pending = false;

        const load = async () => {
            if (document.hidden || pending) return;

            pending = true;
            const abortSignal = AbortSignal.any([controller.signal, AbortSignal.timeout(10_000)]);

            try {
                const rpc = getRpc(url);
                const latest = await rpc.getSlot({ commitment: 'finalized' }).send({ abortSignal });
                const slots = Array.from(
                    { length: initialized ? 1 : BLOCK_COUNT },
                    (_, index) => latest - BigInt(index),
                );
                const values = await Promise.all(
                    slots.map(async (slot): Promise<BlockRow | undefined> => {
                        const block = await rpc
                            .getBlock(slot as Slot, {
                                commitment: 'finalized',
                                maxSupportedTransactionVersion:
                                    MAX_PARSED_TRANSACTION_VERSION as typeof MAX_SUPPORTED_TRANSACTION_VERSION,
                                rewards: true,
                                transactionDetails: 'signatures',
                            })
                            .send({ abortSignal })
                            .catch(() => undefined);

                        if (!block) return undefined;

                        return {
                            count: block.signatures.length,
                            leader: block.rewards?.find(reward => reward.rewardType === 'Fee')?.pubkey,
                            signatures: block.signatures.slice(0, SIGNATURE_COUNT),
                            slot,
                        };
                    }),
                );

                if (!controller.signal.aborted) {
                    if (!values.some(Boolean)) {
                        setFailed(true);
                        return;
                    }

                    initialized = true;
                    setLoaded(true);
                    const rows = values.filter((value): value is BlockRow => value !== undefined);
                    setBlocks(previous =>
                        [...rows, ...previous.filter(row => row.slot < latest)].slice(0, BLOCK_COUNT),
                    );
                    setFailed(false);
                }
            } catch {
                if (!controller.signal.aborted) setFailed(true);
            } finally {
                pending = false;
            }
        };

        void load();
        const interval = window.setInterval(() => void load(), POLL_MS);
        document.addEventListener('visibilitychange', load);

        return () => {
            controller.abort();
            window.clearInterval(interval);
            document.removeEventListener('visibilitychange', load);
        };
    }, [url]);

    const transactions = blocks
        .flatMap(({ signatures, slot }) => signatures.map(signature => ({ signature, slot })))
        .slice(0, SIGNATURE_COUNT);
    const newestBlock = blocks[0];
    const newestTransaction = transactions[0];

    return (
        <div className="feeds" id="blocks">
            {failed && blocks.length > 0 && (
                <p className="activity-state" role="status">
                    Showing previous results. Retrying shortly.
                </p>
            )}
            <section aria-labelledby="latest-blocks-heading">
                <PanelHeading
                    icon={<Grid aria-hidden="true" size={17} />}
                    id="latest-blocks-heading"
                    link={
                        newestBlock ? (
                            <Link href={buildClusterPath(`/block/${newestBlock.slot}`)}>
                                Latest block <ArrowRight aria-hidden="true" size={14} />
                            </Link>
                        ) : undefined
                    }
                    title="Latest blocks"
                />
                <BlocksTable blocks={blocks} buildClusterPath={buildClusterPath} />
            </section>

            <section aria-labelledby="latest-transactions-heading">
                <PanelHeading
                    icon={<Activity aria-hidden="true" size={17} />}
                    id="latest-transactions-heading"
                    link={
                        newestTransaction ? (
                            <Link href={buildClusterPath(`/block/${newestTransaction.slot}`)}>
                                View all <ArrowRight aria-hidden="true" size={14} />
                            </Link>
                        ) : undefined
                    }
                    title="Latest transactions"
                />
                <TransactionsTable
                    buildClusterPath={buildClusterPath}
                    failed={failed}
                    loaded={loaded}
                    transactions={transactions}
                />
            </section>
        </div>
    );
}

function PanelHeading({ icon, id, link, title }: { icon: ReactNode; id: string; link?: ReactNode; title: string }) {
    return (
        <div className="heading">
            <h2 id={id}>
                {icon}
                {title}
            </h2>
            {link}
        </div>
    );
}

function BlocksTable({
    blocks,
    buildClusterPath,
}: {
    blocks: readonly BlockRow[];
    buildClusterPath: (path: string) => string;
}) {
    return (
        <table>
            <thead>
                <tr>
                    <th scope="col">Slot</th>
                    <th scope="col">Leader</th>
                    <th scope="col">Transactions</th>
                </tr>
            </thead>
            <tbody>
                {blocks.map(block => (
                    <tr key={block.slot}>
                        <td>
                            <Link href={buildClusterPath(`/block/${block.slot}`)}>
                                {block.slot.toLocaleString('en-US')}
                            </Link>
                        </td>
                        <td>
                            {block.leader ? (
                                <Link href={buildClusterPath(`/address/${block.leader}`)}>
                                    {abbreviate(block.leader)}
                                </Link>
                            ) : (
                                '—'
                            )}
                        </td>
                        <td>{block.count.toLocaleString()}</td>
                    </tr>
                ))}
            </tbody>
        </table>
    );
}

function TransactionsTable({
    buildClusterPath,
    failed,
    loaded,
    transactions,
}: {
    buildClusterPath: (path: string) => string;
    failed: boolean;
    loaded: boolean;
    transactions: readonly TransactionRow[];
}) {
    if (!transactions.length) {
        const emptyMessage = failed ? 'Unable to load network activity.' : 'Loading network activity…';
        return (
            <p className="activity-state" role="status">
                {loaded ? 'No transactions in recent blocks.' : emptyMessage}
            </p>
        );
    }

    return (
        <table>
            <thead>
                <tr>
                    <th scope="col">Signature</th>
                    <th scope="col">Slot</th>
                    <th scope="col">Status</th>
                </tr>
            </thead>
            <tbody>
                {transactions.map(transaction => (
                    <tr key={transaction.signature}>
                        <td>
                            <Link href={buildClusterPath(`/tx/${transaction.signature}`)}>
                                {abbreviate(transaction.signature)}
                            </Link>
                        </td>
                        <td>
                            <Link href={buildClusterPath(`/block/${transaction.slot}`)}>
                                {transaction.slot.toLocaleString('en-US')}
                            </Link>
                        </td>
                        <td className="positive">Finalized</td>
                    </tr>
                ))}
            </tbody>
        </table>
    );
}

function abbreviate(value: string) {
    return `${value.slice(0, 7)}…${value.slice(-6)}`;
}
