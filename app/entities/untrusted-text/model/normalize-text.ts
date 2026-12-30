/* eslint-disable no-restricted-syntax -- character classes only */
const INVISIBLE = /[\p{Cf}\p{Default_Ignorable_Code_Point}]/gu;
const WHITESPACE_RUN = /\s+/g;
/* eslint-enable no-restricted-syntax */

// NFKC keeps these, because each differs from its ASCII form in meaning. Escapes, because they look alike in an editor.
const ASCII_FORMS = new Map([
    ['\u2018', "'"], // left single quotation mark
    ['\u2019', "'"], // right single quotation mark
    ['\u201C', '"'], // left double quotation mark
    ['\u201D', '"'], // right double quotation mark
    ['\u2010', '-'], // hyphen, also the NFKC form of the non-breaking hyphen
    ['\u2212', '-'], // minus sign
]);

/** Returns the form that a reader sees: no invisible character, one space for a run, and ASCII for a variant of an ASCII character. */
export function normalizeText(text: string): string {
    const visible = text.normalize('NFKC').replaceAll(INVISIBLE, '').replaceAll(WHITESPACE_RUN, ' ');
    return Array.from(visible, character => ASCII_FORMS.get(character) ?? character).join('');
}
