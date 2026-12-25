'use client';

import { Tooltip, TooltipContent, TooltipTrigger } from '@components/shared/ui/tooltip';
import { cn } from '@components/shared/utils';
import { useTokenInfo } from '@entities/token-info';
import { useCluster } from '@providers/cluster';
import type { Address } from '@solana/kit';
import type { PublicKey } from '@solana/web3.js';
import { displayAddress, type TokenLabelInfo } from '@utils/tx';
import { useClusterPath } from '@utils/url';
import { cva, type VariantProps } from 'class-variance-authority';
import Link from 'next/link';
import { useRef, useState } from 'react';

import { EditIcon, NicknameEditor, useNickname } from '@/app/features/nicknames';
import { useVisibility } from '@/app/shared/lib/visibility';

import { Copyable } from './Copyable';
import { useMidTruncation } from './useMidTruncation';

const rowVariants = cva('relative flex w-full min-w-0 items-baseline overflow-x-clip px-px', {
    defaultVariants: {
        alignRight: false,
        tone: 'link',
    },
    variants: {
        alignRight: {
            false: '',
            true: 'md:justify-end',
        },
        // Set on the row, so the copy icon takes the colour too.
        tone: { inherit: '', link: '', warning: 'text-yellow-500' },
    },
});

const textVariants = cva('relative min-w-0 overflow-hidden font-mono', {
    defaultVariants: { tone: 'link' },
    variants: {
        // Colours the outline that `address-highlight` adds on hover.
        tone: { inherit: 'outline-current', link: '', warning: 'outline-current' },
    },
});

const linkVariants = cva('', {
    defaultVariants: { tone: 'link' },
    variants: {
        tone: {
            inherit: 'text-inherit hover:text-inherit',
            link: '',
            warning: 'text-inherit hover:text-inherit',
        },
    },
});

const editButtonVariants = cva('ms-1.5 flex-none shrink-0 cursor-pointer border-0 bg-transparent p-0', {
    defaultVariants: { tone: 'link' },
    variants: {
        tone: { inherit: 'text-inherit', link: 'text-muted', warning: 'text-inherit' },
    },
});

type Props = {
    alignRight?: boolean;
    className?: string;
    link?: boolean;
    raw?: boolean;
    noTruncate?: boolean;
    /**
     * Wraps the text instead of truncating it, because a table cell grows to fit its content and never truncates.
     * A raw address still mid-truncates.
     */
    wrapLabel?: boolean | undefined;
    /** Shows in place of an address that has no explorer label. */
    fallbackText?: string | undefined;
    tokenLabelInfo?: TokenLabelInfo | undefined;
    fetchTokenLabelInfo?: boolean | undefined;
    'aria-label'?: string;
    noCopy?: boolean;
    noNicknameEditing?: boolean;
    /** Keeps the address on one line of a sentence: a nickname then replaces the address, which moves to the tooltip. */
    inline?: boolean;
    /** `inherit` takes the colour of the text around the address, such as a sentence that states a failure. `warning` marks an unverified token. */
    tone?: VariantProps<typeof linkVariants>['tone'];
} & ({ address: Address; pubkey?: PublicKey } | { address?: Address; pubkey: PublicKey });

export function Address({
    address: suppliedAddress,
    pubkey,
    alignRight,
    link,
    raw,
    noTruncate,
    wrapLabel,
    fallbackText,
    tokenLabelInfo,
    className,
    fetchTokenLabelInfo,
    'aria-label': ariaLabel,
    noCopy,
    noNicknameEditing,
    inline,
    tone,
}: Props) {
    const address = suppliedAddress ?? pubkey?.toBase58();
    if (address === undefined) throw new Error('Address requires an address or pubkey');
    const { cluster, genesisHash } = useCluster();
    const addressPath = useClusterPath({ pathname: `/address/${address}` });
    const [editor, setEditor] = useState<'closed' | 'open' | 'unmounted'>('unmounted');
    const nickname = useNickname(address);
    const { ref: visibilityRef, isVisible } = useVisibility(fetchTokenLabelInfo);

    const display = displayAddress(address, cluster, tokenLabelInfo);

    let addressLabel = raw ? address : display;

    const shouldFetchTokenInfo = fetchTokenLabelInfo && isVisible;
    const { tokenInfo } = useTokenInfo({ cluster, genesisHash, mint: shouldFetchTokenInfo ? address : undefined });
    if (tokenInfo) {
        addressLabel = displayAddress(address, cluster, tokenInfo);
    }

    if (fallbackText && addressLabel === address) {
        addressLabel = fallbackText;
    }

    const displayText = nickname ? `"${nickname}" (${addressLabel})` : addressLabel;

    // Mid-truncation applies to raw 44-char addresses. When a nickname is shown the address
    // line always truncates regardless of the noTruncate prop (the nickname makes it necessary).
    const isMidTruncateCandidate = (!noTruncate || !!nickname) && addressLabel === address;

    const editBtnRef = useRef<HTMLButtonElement>(null);
    const { rowRef, hiddenTextRef, isMidTruncated, midTruncatedText } = useMidTruncation(
        isMidTruncateCandidate,
        address,
        {
            trailingRef: editBtnRef,
        },
    );

    const handleMouseEnter = (text: string) => {
        const elements = document.querySelectorAll(`[data-address="${text}"]`);
        elements.forEach(el => {
            (el as HTMLElement).classList.add('address-highlight');
        });
    };

    const handleMouseLeave = (text: string) => {
        const elements = document.querySelectorAll(`[data-address="${text}"]`);
        elements.forEach(el => {
            (el as HTMLElement).classList.remove('address-highlight');
        });
    };

    const visibleText = isMidTruncated ? midTruncatedText : displayText;

    const wraps = wrapLabel && !nickname;
    const innerTextClassName = cn(
        'font-mono',
        !nickname && !noTruncate && !wraps && 'truncate',
        wraps && 'whitespace-normal [overflow-wrap:anywhere]',
        nickname && 'block min-w-0',
    );

    // When a nickname is set, render it and the address label as two stacked lines
    // so neither overflows on narrow (mobile) viewports. A sentence has no room for a second line.
    const nicknameDisplay = nickname ? (
        <span className="flex min-w-0 flex-col">
            <span className="truncate font-mono">&quot;{nickname}&quot;</span>
            {!inline && (
                <span className="truncate font-mono text-muted">
                    {isMidTruncated ? midTruncatedText : addressLabel}
                </span>
            )}
        </span>
    ) : undefined;

    const innerContent = link ? (
        <Link href={addressPath} className={cn(innerTextClassName, linkVariants({ tone }))}>
            {nickname ? nicknameDisplay : visibleText}
        </Link>
    ) : (
        <span className={cn(innerTextClassName, className)}>{nickname ? nicknameDisplay : visibleText}</span>
    );

    const addressDisplay = isMidTruncateCandidate ? (
        <Tooltip>
            <TooltipTrigger asChild>
                <span
                    data-address={address}
                    className={textVariants({ tone })}
                    onMouseEnter={() => handleMouseEnter(address)}
                    onMouseLeave={() => handleMouseLeave(address)}
                >
                    {innerContent}
                </span>
            </TooltipTrigger>
            {(isMidTruncated || (inline && nickname)) && (
                <TooltipContent>
                    <span className="font-mono">{address}</span>
                </TooltipContent>
            )}
        </Tooltip>
    ) : (
        <span
            data-address={address}
            className={textVariants({ tone })}
            onMouseEnter={() => handleMouseEnter(address)}
            onMouseLeave={() => handleMouseLeave(address)}
            title={nickname ? displayText : undefined}
        >
            {innerContent}
        </span>
    );

    return (
        <span ref={visibilityRef} className="block w-full min-w-0">
            <div ref={rowRef} className={rowVariants({ alignRight: Boolean(alignRight), tone })} aria-label={ariaLabel}>
                {/* Hidden span for measuring the natural text width — absolutely positioned so it doesn't affect layout */}
                {isMidTruncateCandidate && (
                    <span
                        ref={hiddenTextRef}
                        className="pointer-events-none invisible absolute whitespace-nowrap font-mono"
                        aria-hidden
                    >
                        {addressLabel}
                    </span>
                )}
                {noCopy ? addressDisplay : <Copyable text={address}>{addressDisplay}</Copyable>}
                {!noNicknameEditing && (
                    <button
                        ref={editBtnRef}
                        className={editButtonVariants({ tone })}
                        onClick={e => {
                            e.stopPropagation();
                            setEditor('open');
                        }}
                        title="Edit nickname"
                        style={{ fontSize: '0.875rem', lineHeight: 1 }}
                    >
                        <EditIcon className="-mt-0.5" />
                    </button>
                )}
                {!noNicknameEditing && editor !== 'unmounted' && (
                    <NicknameEditor address={address} open={editor === 'open'} onClose={() => setEditor('closed')} />
                )}
            </div>
        </span>
    );
}
