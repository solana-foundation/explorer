import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const FACTORIES = ['createSolanaRpc', 'createSolanaRpcFromTransport', 'createDefaultRpcTransport'];
const SOURCE_EXTENSIONS = ['.ts', '.tsx', '.js', '.jsx', '.mjs'];
const APP_DIR = path.resolve(__dirname, '../../../..');
const RPC_DIR = path.join('shared', 'lib', 'rpc') + path.sep;

describe('RPC client creation', () => {
    // A client created elsewhere has no provider, so a method that changes would have to be fixed there separately.
    it('should happen only in the shared rpc module', () => {
        const files = readdirSync(APP_DIR, { encoding: 'utf8', recursive: true }).filter(
            file => SOURCE_EXTENSIONS.includes(path.extname(file)) && !file.includes('__tests__'),
        );
        const creators = files.filter(file => usesFactory(path.join(APP_DIR, file)));

        // The module itself must be found, or the search has stopped working.
        expect(creators).toContain(path.join(RPC_DIR, 'get-rpc.ts'));
        expect(creators.filter(file => !file.startsWith(RPC_DIR))).toEqual([]);
    });
});

function usesFactory(file: string): boolean {
    const text = readFileSync(file, 'utf8');
    if (!FACTORIES.some(name => text.includes(name))) return false;
    // Parsed rather than searched as text, so a comment that names a factory does not count.
    return namesFactory(ts.createSourceFile(file, text, ts.ScriptTarget.Latest));
}

function namesFactory(node: ts.Node): boolean {
    if (ts.isIdentifier(node) && FACTORIES.includes(node.text)) return true;
    return ts.forEachChild(node, child => namesFactory(child) || undefined) ?? false;
}
