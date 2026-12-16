import type { BackoffOptions } from '@utils/with-backoff';

import { isRateLimited } from './rpc-errors';

export const RATE_LIMIT_BACKOFF_OPTIONS: BackoffOptions = {
    initialDelay: 500,
    maxRetries: 4,
    shouldRetry: isRateLimited,
};
