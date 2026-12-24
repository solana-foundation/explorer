import { Logger } from '@/app/shared/lib/logger';

export function reportFailure(
    kind:
        'idl-build' | 'idl-unavailable' | 'metadata-unavailable' | 'overloaded' | 'paused' | 'timeout' | 'token-lookup',
    extras: { signature: string } & Record<string, unknown>,
): void {
    // Sentry groups events by message, so the message holds the kind.
    Logger.warn(`[transaction-explanation] Explanation failure: ${kind}`, {
        sentry: true,
        sentryExtras: { ...extras, kind },
    });
}
