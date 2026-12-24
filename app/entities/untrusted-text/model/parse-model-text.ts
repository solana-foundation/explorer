import { parse } from 'tldts';

export type ModelTextRejection = 'length' | 'link';

type ParsedModelText = { status: 'ok'; text: string } | { status: 'rejected'; reason: ModelTextRejection };

/** Rejects text that is over `maxLength` or that holds a link, a domain, or a handle outside `allowedNames`. */
export function parseModelText(
    { allowedNames, maxLength }: { allowedNames: readonly string[]; maxLength: number },
    text: string,
): ParsedModelText {
    if (text.length > maxLength) return { reason: 'length', status: 'rejected' };
    return hasLink(allowedNames, text) ? { reason: 'link', status: 'rejected' } : { status: 'ok', text };
}

// Wallets resolve these names, but the public suffix list of tldts holds registered domains only.
const NAME_SERVICE_SUFFIXES = ['sol', 'eth', 'bonk', 'poor', 'abc', 'backpack', 'skr', 'crypto', 'wallet'];
const MIN_HANDLE_LENGTH = 3;

/* eslint-disable no-restricted-syntax -- character classes only: tldts decides what is a domain */
// A browser drops each of these characters from a host, so `evil.com` can hide behind one.
const INVISIBLE = /[\p{Cf}\p{Default_Ignorable_Code_Point}]/gu;
const OUTSIDE_HOST = /[^\p{L}\p{M}\p{N}\p{S}._-]+/u;
// Each of these can be part of a host, as in `💩.la`, and can also wrap one, as in `<evil.com>`.
const HOST_WRAPPER = /[\p{S}_-]+/u;
/* eslint-enable no-restricted-syntax */

function hasLink(allowedNames: readonly string[], text: string): boolean {
    // Browsers read the ideographic full stop as a dot in a domain. NFKC covers the fullwidth one.
    const visible = text.normalize('NFKC').replaceAll(INVISIBLE, '').replaceAll('。', '.').toLowerCase();
    if (visible.includes('://') || visible.split(' ').some(hasHandle)) return true;

    const allowed = new Set(allowedNames.flatMap(name => name.toLowerCase().split(' ')));
    const isForbidden = (host: string) => !allowed.has(host) && isDomain(host);
    return visible
        .split(OUTSIDE_HOST)
        .some(host => !allowed.has(host) && [host, ...host.split(HOST_WRAPPER)].some(isForbidden));
}

function hasHandle(word: string): boolean {
    const at = word.indexOf('@');
    return at !== -1 && word.length - at > MIN_HANDLE_LENGTH;
}

// "failed.It" with no space rejects a good answer, because `.it` is a real suffix. A missed link costs more.
function isDomain(host: string): boolean {
    const { domain, isIcann } = parse(host, {
        detectIp: false,
        extraSuffixes: { icann: NAME_SERVICE_SUFFIXES },
        extractHostname: false,
        validateHostname: false,
    });
    return isIcann === true && domain !== null;
}
