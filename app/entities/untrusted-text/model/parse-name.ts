// A program author picks these names, so a crafted one can still put a few words into a prompt. The limits keep it short.
const MAX_NAME_LENGTH = 48;
const MAX_NAME_WORDS = 6;
// eslint-disable-next-line no-restricted-syntax -- a closed set of characters, so a name holds no link and no markup
const NAME = /^[A-Za-z_][\w -]*$/;

/** Returns the text when it has the shape of a program, instruction, or error name, else `undefined`. */
export function parseName(text: string): string | undefined {
    const isName = text.length <= MAX_NAME_LENGTH && NAME.test(text) && countWords(text) <= MAX_NAME_WORDS;
    return isName ? text : undefined;
}

// A change of case is no word break, because real error names such as `SourceAndDestinationMintCannotBeTheSame` have more words.
function countWords(name: string): number {
    return name.replaceAll('_', ' ').replaceAll('-', ' ').split(' ').filter(Boolean).length;
}
