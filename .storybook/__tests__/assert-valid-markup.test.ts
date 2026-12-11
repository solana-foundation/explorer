// @vitest-environment jsdom

import { afterEach, describe, expect, it } from 'vitest';

import { assertValidMarkup } from '../assert-valid-markup';

describe('assertValidMarkup', () => {
    afterEach(() => {
        document.body.replaceChildren();
    });

    it('should pass valid markup whose text contains CR and NUL', () => {
        const log = document.createElement('span');
        log.textContent = 'log line\r\nnext';
        const name = document.createElement('span');
        name.textContent = 'NAME\u0000\u0000';
        document.body.append(log, name);

        expect(assertValidMarkup).not.toThrow();
    });

    it('should throw on a div inside a p', () => {
        const paragraph = document.createElement('p');
        paragraph.append(document.createElement('div'));
        document.body.append(paragraph);

        expect(assertValidMarkup).toThrow('The HTML parser builds a different DOM from the story markup.');
    });
});
