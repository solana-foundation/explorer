// The path of an RPC URL can be its access token. The SDK filters only query values with a known name.

const REQUEST_CATEGORIES = new Set(['fetch', 'http', 'xhr']);

// Each of these repeats the part of the URL that the origin leaves out.
const URL_PART_KEYS = new Set(['http.fragment', 'http.query', 'http.target', 'url.fragment', 'url.path', 'url.query']);

/**
 * Leaves only the origin of the URL in the breadcrumb of an outgoing request.
 * @param {import('@sentry/core').Breadcrumb} breadcrumb
 * @returns {import('@sentry/core').Breadcrumb}
 */
export function redactRequestBreadcrumb(breadcrumb) {
    const { category, data } = breadcrumb;
    if (!data || !category || !REQUEST_CATEGORIES.has(category)) return breadcrumb;
    return { ...breadcrumb, data: redactData(data) };
}

/**
 * Leaves only the origin of the URL in the span of an outgoing request.
 * @param {import('@sentry/core').SpanJSON} span
 * @returns {import('@sentry/core').SpanJSON}
 */
export function redactRequestSpan(span) {
    if (span.op !== 'http.client' && span.data['otel.kind'] !== 'CLIENT') return span;
    return {
        ...span,
        data: redactData(span.data),
        ...(span.description !== undefined && { description: keepOrigins(span.description) }),
    };
}

/**
 * Removes `customUrl` from the page address and the referrer of a browser event.
 * @template {import('@sentry/core').Event} T
 * @param {T} event
 * @returns {T}
 */
export function redactPageEvent(event) {
    const { request } = event;
    if (!request) return event;
    const { headers, url } = request;
    return {
        ...event,
        request: {
            ...request,
            ...(headers && { headers: redactData(headers, redactPageText) }),
            ...(url !== undefined && { url: redactPageText(url) }),
        },
    };
}

/**
 * Leaves only the origin of a URL of another host in a browser span, and removes `customUrl` from any other URL.
 * @param {import('@sentry/core').SpanJSON} span
 * @returns {import('@sentry/core').SpanJSON}
 */
export function redactPageSpan(span) {
    return {
        ...span,
        data: redactData(span.data, redactPageText),
        ...(span.description !== undefined && { description: redactPageText(span.description) }),
    };
}

/**
 * @template {Record<string, unknown>} T
 * @param {T} data
 * @param {(text: string) => string} redactText
 * @returns {T}
 */
function redactData(data, redactText = keepOrigins) {
    const entries = Object.entries(data)
        .filter(([key]) => !URL_PART_KEYS.has(key))
        .map(([key, value]) => [key, typeof value === 'string' ? redactText(value) : value]);
    return /** @type {T} */ Object.fromEntries(entries);
}

/** @param {string} text */
function keepOrigins(text) {
    return text.split(' ').map(keepOrigin).join(' ');
}

/** @param {string} text */
function redactPageText(text) {
    const { origin } = globalThis.location;
    const words = text.split(' ').map(word => {
        // The whole query goes, because an unencoded `customUrl` spills into the params after it.
        const shown = word.includes('customUrl=') ? word.slice(0, Math.max(0, word.indexOf('?'))) : word;
        return shown === origin || shown.startsWith(`${origin}/`) ? shown : keepOrigin(shown);
    });
    return words.join(' ');
}

/** @param {string} word */
function keepOrigin(word) {
    if (!word.includes('://')) return word;
    return URL.canParse(word) ? new URL(word).origin : '[redacted]';
}
