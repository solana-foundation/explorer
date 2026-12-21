import { describe, expect, it } from 'vitest';

import { buildTransactionTabs } from '../transaction-tabs';

const paths = (tabs: { path: string }[]) => tabs.map(t => t.path);

describe('buildTransactionTabs', () => {
    it('should drop the Logs tab but keep Programs when a transaction has no logs', () => {
        const tabs = buildTransactionTabs({ hasLogs: false, hasTokens: false, isXxl: false });

        expect(paths(tabs)).toEqual(['summary', 'accounts', 'programs']);
    });

    it('should keep the Logs tab when a transaction has logs', () => {
        const tabs = buildTransactionTabs({ hasLogs: true, hasTokens: false, isXxl: false });

        expect(paths(tabs)).toEqual(['summary', 'accounts', 'programs', 'logs']);
    });

    it('should include the Tokens tab only when there are token balances', () => {
        expect(paths(buildTransactionTabs({ hasLogs: true, hasTokens: true, isXxl: false }))).toEqual([
            'summary',
            'accounts',
            'tokens',
            'programs',
            'logs',
        ]);
        expect(paths(buildTransactionTabs({ hasLogs: true, hasTokens: false, isXxl: false }))).not.toContain('tokens');
    });

    it('should fold Logs into "Programs & Logs" on xxl when there are logs', () => {
        const tabs = buildTransactionTabs({ hasLogs: true, hasTokens: false, isXxl: true });

        expect(paths(tabs)).toEqual(['summary', 'accounts', 'programs']);
        expect(tabs.find(t => t.path === 'programs')?.title).toBe('Programs & Logs');
    });

    it('should leave the Programs tab unchanged on xxl when there are no logs', () => {
        const tabs = buildTransactionTabs({ hasLogs: false, hasTokens: false, isXxl: true });

        expect(paths(tabs)).toEqual(['summary', 'accounts', 'programs']);
        expect(tabs.find(t => t.path === 'programs')?.title).toBe('Programs');
    });
});
