export type TransactionTab = { path: string; title: string };

const ALL_TRANSACTION_TABS: TransactionTab[] = [
    { path: 'summary', title: 'Summary' },
    { path: 'accounts', title: 'Accounts' },
    { path: 'tokens', title: 'Tokens' },
    { path: 'programs', title: 'Programs' },
    { path: 'logs', title: 'Logs' },
];

export function buildTransactionTabs({
    hasTokens,
    hasLogs,
    isXxl,
}: {
    hasTokens: boolean;
    hasLogs: boolean;
    isXxl: boolean;
}): TransactionTab[] {
    const base = ALL_TRANSACTION_TABS.filter(t => t.path !== 'tokens' || hasTokens).filter(
        t => t.path !== 'logs' || hasLogs,
    );
    if (isXxl && hasLogs) {
        return base
            .filter(t => t.path !== 'logs')
            .map(t => (t.path === 'programs' ? { path: 'programs', title: 'Programs & Logs' } : t));
    }
    return base;
}
