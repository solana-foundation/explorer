import { describe, it } from 'vitest';

import { trackEvent } from '../track-event';

describe('trackEvent', () => {
    it('should not type-check an event name longer than the GA4 limit', () => {
        trackEvent('a123456789b123456789c123456789d123456789');
        // @ts-expect-error 41 characters
        trackEvent('a123456789b123456789c123456789d123456789e');
    });
});
