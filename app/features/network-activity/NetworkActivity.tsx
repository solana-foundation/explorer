'use client';

import { getRpc, useBuildClusterPath, useCluster } from '@entities/cluster';
import type { Slot } from '@solana/kit';
import Link from 'next/link';
import { type ReactNode, useEffect, useState } from 'react';

type BlockRow = { slot: bigint; count: number; signatures: readonly string[] };

const POLL_MS = 15_000;
const BLOCK_COUNT = 5;
const SIGNATURE_COUNT = 5;

/** A compact, bounded activity view for the dashboard. */
export function NetworkActivity() {
    const { connectableUrl: url } = useCluster();
    if (!url) return undefined;
    return <Feed key={url} url={url} />;
}
function Feed({ url }: { url: string }) {
    const buildClusterPath = useBuildClusterPath();
    const [blocks, setBlocks] = useState<BlockRow[]>([]);
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        const controller = new AbortController();
        let pending = false;
        let initialized = false;

        const load = async () => {
            if (document.hidden || pending) return;
            pending = true;
            const abortSignal = AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]);
            try {
                const rpc = getRpc(url);
                const latest = await rpc.getSlot({ commitment: 'confirmed' }).send({ abortSignal });
                const slots = Array.from(
                    { length: initialized ? 1 : BLOCK_COUNT },
                    (_, index) => latest - BigInt(index),
                );
                const values = await Promise.all(
                    slots.map(async (slot): Promise<BlockRow | undefined> => {
                        const block = await rpc
                            .getBlock(slot as Slot, {
                                commitment: 'confirmed',
                                maxSupportedTransactionVersion: 0,
                                rewards: false,
                                transactionDetails: 'signatures',
                            })
                            .send({ abortSignal })
                            .catch(() => undefined);
                        return block == undefined
                            ? undefined
                            : {
                                  count: block.signatures.length,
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
        .flatMap(block => block.signatures.map(signature => ({ signature, slot: block.slot })))
        .slice(0, SIGNATURE_COUNT);

    return (
        <div className="grid gap-6 md:grid-cols-2">
            <ActivityPanel title="Recent blocks" failure={failed}>
                {blocks.map(block => (
                    <ActivityRow
                        label={`Block ${block.slot}, ${block.count} ${block.count === 1 ? 'transaction' : 'transactions'}`}
                        key={block.slot.toString()}
                        href={buildClusterPath(`/block/${block.slot}`)}
                    >
                        <span>{block.slot.toLocaleString()}</span>
                        <span>
                            {block.count.toLocaleString()} {block.count === 1 ? 'transaction' : 'transactions'}
                        </span>
                    </ActivityRow>
                ))}
            </ActivityPanel>
            <ActivityPanel title="Latest transactions" failure={failed}>
                {transactions.map(transaction => (
                    <ActivityRow
                        label={`Transaction ${transaction.signature}, slot ${transaction.slot}`}
                        key={transaction.signature}
                        href={buildClusterPath(`/tx/${transaction.signature}`)}
                    >
                        <span>{abbreviate(transaction.signature)}</span>
                        <span>Slot {transaction.slot.toLocaleString()}</span>
                    </ActivityRow>
                ))}
            </ActivityPanel>
        </div>
    );
}

function ActivityPanel({ children, failure, title }: { children: ReactNode; failure: boolean; title: string }) {
    return (
        <section className="network-panel">
            <header className="mb-3">
                <h2 className="mb-0 text-base text-white">{title}</h2>
            </header>
            <div className="divide-y divide-outer-space-800">
                {failure && Array.isArray(children) && children.length > 0 && (
                    <p role="status">Showing previous results. Retrying shortly.</p>
                )}
                {children}
                {Array.isArray(children) && children.length === 0 && (
                    <p className="px-4 py-3 text-sm text-outer-space-300">
                        {failure ? 'Activity is unavailable' : 'Loading activity'}
                    </p>
                )}
            </div>
        </section>
    );
}

function ActivityRow({ children, href, label }: { children: ReactNode; href: string; label: string }) {
    return (
        <Link
            className="flex items-center justify-between gap-2 py-3 text-xs hover:bg-outer-space-800 focus-visible:bg-outer-space-800 sm:text-sm [&>span:first-child]:font-mono [&>span:last-child]:text-outer-space-200"
            aria-label={label}
            prefetch={false}
            href={href}
        >
            {children}
        </Link>
    );
}

function abbreviate(value: string) {
    return `${value.slice(0, 8)}…${value.slice(-6)}`;
}
