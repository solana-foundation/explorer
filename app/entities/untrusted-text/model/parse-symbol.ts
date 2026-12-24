import { parseModelText } from './parse-model-text';

const MAX_SYMBOL_LENGTH = 16;

/** Returns the text when it has the shape of a token symbol, else `undefined`. */
export function parseSymbol(text: string): string | undefined {
    const isWord = text !== '' && [...text].every(character => character.trim() !== '');
    // `@` starts a handle, and also a reference such as `@a0` in the model input.
    if (!isWord || text.includes('@')) return undefined;
    return parseModelText({ allowedNames: [], maxLength: MAX_SYMBOL_LENGTH }, text).status === 'ok' ? text : undefined;
}
