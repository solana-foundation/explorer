import { normalizeText } from './normalize-text';
import { findLink } from './parse-model-text';

const MAX_SYMBOL_LENGTH = 16;
const FORBIDDEN_CHARACTERS = [
    '@', // starts a handle, and a reference of the model input such as `@a0`
    '<', // starts a control token of a model, such as `<|im_end|>`
    '>', // ends a control token
    '|', // delimits the name of a control token
];

/** Returns the normal form of the text when it has the shape of a token symbol, else `undefined`. */
export function parseSymbol(rawText: string): string | undefined {
    const text = normalizeText(rawText);
    if (text === '' || text.length > MAX_SYMBOL_LENGTH || text.includes(' ')) return undefined;
    if (FORBIDDEN_CHARACTERS.some(character => text.includes(character))) return undefined;
    return findLink([], text) === undefined ? text : undefined;
}
