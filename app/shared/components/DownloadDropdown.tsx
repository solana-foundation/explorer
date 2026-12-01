'use client';

// TODO: encodeTransactionData is generic byte encoding — move to a shared entity (e.g. @shared/bytes)
import { Button } from '@components/shared/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@components/shared/ui/dropdown-menu';
import { encodeTransactionData as encodeBytes, type EncodingFormat } from '@entities/transaction-data';
import type { ReadonlyUint8Array } from '@solana/kit';
import React from 'react';
import { Download } from 'react-feather';

export enum DownloadState {
    Downloaded = 'downloaded',
    Idle = 'idle',
}

import { Logger } from '@/app/shared/lib/logger';
import { triggerDownloadText } from '@/app/shared/lib/triggerDownload';

const DEFAULT_ENCODINGS: EncodingFormat[] = ['hex', 'base58', 'base64'];

const DefaultTrigger = React.forwardRef<HTMLButtonElement, { disabled: boolean }>(({ disabled, ...props }, ref) => (
    <Button ref={ref} variant="outline" size="sm" aria-label="Download" disabled={disabled} {...props}>
        <Download size={12} />
        <span className="hidden md:inline">Download</span>
    </Button>
));
DefaultTrigger.displayName = 'DefaultTrigger';

export function DownloadDropdown({
    data,
    loading = false,
    disabled = false,
    error,
    filename,
    encodings = DEFAULT_ENCODINGS,
    onOpenChange,
    onDownload,
    children,
}: {
    data: ReadonlyUint8Array | undefined;
    loading?: boolean;
    disabled?: boolean;
    error?: Error | undefined;
    filename: string;
    encodings?: EncodingFormat[];
    onOpenChange?: (open: boolean) => void;
    onDownload?: () => void;
    children?: React.ReactNode;
}) {
    if (encodings.length <= 1) {
        const [encoding] = encodings;
        const trigger = children ?? <DefaultTrigger disabled={loading || disabled} />;
        if (React.isValidElement(trigger)) {
            return React.cloneElement(trigger as React.ReactElement<React.ButtonHTMLAttributes<HTMLButtonElement>>, {
                onClick: () => {
                    if (data && encoding) {
                        const ok = handleDownload(data, encoding, filename);
                        if (ok) onDownload?.();
                    }
                },
            });
        }
        return trigger;
    }

    return (
        <DropdownMenu {...(onOpenChange !== undefined && { onOpenChange })}>
            <DropdownMenuTrigger asChild>{children ?? <DefaultTrigger disabled={disabled} />}</DropdownMenuTrigger>
            <DropdownMenuContent align="end">
                {error ? (
                    <DropdownMenuItem disabled>Failed to load data</DropdownMenuItem>
                ) : (
                    encodings.map(encoding => (
                        <DropdownMenuItem
                            key={encoding}
                            disabled={loading || !data}
                            onClick={() => {
                                if (data) {
                                    const ok = handleDownload(data, encoding, filename);
                                    if (ok) onDownload?.();
                                }
                            }}
                        >
                            {loading ? `Loading ${encoding}…` : `Download ${encoding}`}
                        </DropdownMenuItem>
                    ))
                )}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}

function handleDownload(data: ReadonlyUint8Array, encoding: EncodingFormat, filename: string): boolean {
    try {
        const encoded = encodeBytes(data, encoding);
        triggerDownloadText(encoded, `${filename}_${encoding}.txt`);
        return true;
    } catch (err) {
        Logger.error(new Error(`Failed to download ${encoding} file`, { cause: err }));
        return false;
    }
}
