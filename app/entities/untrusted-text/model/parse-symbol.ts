import { normalizeText } from './normalize-text';
import { findLink } from './parse-model-text';

const MAX_SYMBOL_LENGTH = 16;
// `@` starts a handle and a reference such as `@a0`. The others are in the control tokens of a model, such as `<|im_end|>`.
const FORBIDDEN_CHARACTERS = ['@', '<', '|', '>'];

/** Returns the normal form of the text when it has the shape of a token symbol, else `undefined`. */
export function parseSymbol(rawText: string): string | undefined {
    const text = normalizeText(rawText);
    if (text === '' || text.length > MAX_SYMBOL_LENGTH || text.includes(' ')) return undefined;
    if (FORBIDDEN_CHARACTERS.some(character => text.includes(character))) return undefined;
    return findLink([], text) === undefined ? text : undefined;
}
