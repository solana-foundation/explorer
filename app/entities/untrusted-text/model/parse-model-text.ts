import { parse } from 'tldts';

import { normalizeText } from './normalize-text';

export type ModelTextRejection = 'character' | 'length' | 'link';

type ParsedModelText =
    { status: 'ok'; text: string } | { status: 'rejected'; reason: ModelTextRejection; token: string };

/**
 * Returns the normal form of the text. Rejects text that is over `maxLength`, or that holds a URL, a handle, a domain,
 * or a look-alike character outside `allowedNames`.
 */
export function parseModelText(
    { allowedNames, maxLength }: { allowedNames: readonly string[]; maxLength: number },
    rawText: string,
): ParsedModelText {
    const text = normalizeText(rawText);
    if (text.length > maxLength) return { reason: 'length', status: 'rejected', token: String(text.length) };
    const link = findLink(allowedNames, text);
    if (link !== undefined) return { reason: 'link', status: 'rejected', token: link };
    const character = findUnexpectedCharacter(allowedNames, text);
    if (character !== undefined) return { reason: 'character', status: 'rejected', token: character };
    return { status: 'ok', text };
}

// Wallets resolve names with these suffixes. DNS does not, so the public suffix list of tldts does not hold them.
const NAME_SERVICE_SUFFIXES = [
    'sol',
    'eth',
    'bonk',
    'poor',
    'abc',
    'backpack',
    'skr',
    'crypto',
    'wallet',
    'glow',
    'nft',
    'x',
];
const MIN_HANDLE_LENGTH = 3;

/* eslint-disable no-restricted-syntax -- character classes only: tldts decides what is a domain */
const OUTSIDE_HOST = /[^\p{L}\p{M}\p{N}\p{S}._-]+/u;
// Each of these can be part of a host, as in `💩.la`, and can also wrap one, as in `<evil.com>`.
const HOST_WRAPPER = /[\p{S}_-]+/u;
// Any other character can look like an ASCII one, as the Cyrillic `о` does in `evil.cоm`.
const UNEXPECTED_CHARACTER = /[^ -~–—→↔≈×≤≥]/u;
/* eslint-enable no-restricted-syntax */

/** Returns the first URL, handle, or domain in a text that {@link normalizeText} returned. */
export function findLink(allowedNames: readonly string[], text: string): string | undefined {
    const lowerText = text.toLowerCase();
    const word = lowerText.split(' ').find(part => part.includes('://') || hasHandle(part));
    if (word !== undefined) return word;

    const allowed = new Set(allowedNames.flatMap(name => name.toLowerCase().split(' ')));
    const isForbidden = (host: string) => !allowed.has(host) && isDomain(host);
    return lowerText
        .split(OUTSIDE_HOST)
        .find(host => !allowed.has(host) && [host, ...host.split(HOST_WRAPPER)].some(isForbidden));
}

function findUnexpectedCharacter(allowedNames: readonly string[], text: string): string | undefined {
    const names = allowedNames.filter(name => UNEXPECTED_CHARACTER.test(name));
    return UNEXPECTED_CHARACTER.exec(names.reduce((rest, name) => rest.replaceAll(name, ''), text))?.[0];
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
