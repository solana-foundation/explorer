import { isTransactionIndexKey, toTransactionIndexKey } from '@explorer/parsers/transaction';

import { SearchGroup } from '../lib/filter-tabs';
import type { SearchOptions, SearchProvider } from '../lib/types';

/**
 * Fallback search provider that matches transaction index keys.
 *
 * When a user types a base-58 string that decodes to exactly 64 bytes (the
 * length of an Ed25519 signature), or a 64-char hex v2 transaction ID, this
 * provider offers a link to the transaction detail page (`/tx/<key>`).
 * A hex ID links by its lowercase form, as block and history links do, so one v2 transaction has one URL.
 *
 * @example
 * // Paste a transaction signature into the search bar:
 * // 5VERv8NMvzbJMEkV8xnrLkEaWRtSz9CosKDYjCJjBRnbJLgp8uirBgmQpjKhoR4tjF3ZpRzrFmBV6UjKdiSZkQU
 */
export const transactionSearchProvider: SearchProvider = {
    kind: 'fallback',
    name: 'transaction',
    priority: 20,
    search(query: string): SearchOptions[] {
        if (!isTransactionIndexKey(query)) return [];
        // Only a hex ID differs from its own index key.
        const isHexTransactionId = toTransactionIndexKey(query) !== query;

        return [
            {
                label: SearchGroup.Transactions,
                options: [
                    {
                        label: query,
                        pathname: `/tx/${isHexTransactionId ? query.toLowerCase() : query}`,
                        type: 'tx',
                        value: [query],
                    },
                ],
            },
        ];
    },
};
