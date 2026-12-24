/* eslint-disable no-restricted-syntax -- character classes only */
const INVISIBLE = /[\p{Cf}\p{Default_Ignorable_Code_Point}]/gu;
const WHITESPACE_RUN = /\s+/g;
/* eslint-enable no-restricted-syntax */

const ASCII_FORMS = new Map([
    ['‘', "'"],
    ['’', "'"],
    ['“', '"'],
    ['”', '"'],
    ['‐', '-'],
    ['−', '-'],
]);

/** Returns the form that a reader sees: no invisible character, one space for a run, and ASCII for a variant of an ASCII character. */
export function normalizeText(text: string): string {
    const visible = text.normalize('NFKC').replaceAll(INVISIBLE, '').replaceAll(WHITESPACE_RUN, ' ');
    return Array.from(visible, character => ASCII_FORMS.get(character) ?? character).join('');
}
