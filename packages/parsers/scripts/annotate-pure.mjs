// Marks module-scope Struct factory calls pure in dist, because `tsc` does not, and `agadoo` (`test:treeshakability`)
// fails on an unmarked call. Only that check needs the marks: remove this script together with it.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const FACTORY_BY_FILE = {
    'address.js': 'define',
    'program-registry.js': 'enums',
    'signature.js': 'define',
};

for (const [file, factory] of Object.entries(FACTORY_BY_FILE)) {
    const target = fileURLToPath(new URL(`../dist/${file}`, import.meta.url));
    const source = readFileSync(target, 'utf8');
    const annotated = source.replaceAll(`= ${factory}(`, `= /*#__PURE__*/ ${factory}(`);
    if (annotated === source) {
        throw new Error(`annotate-pure: no ${factory}() call sites found in dist/${file}`);
    }
    writeFileSync(target, annotated);
}
