import { gen } from '@__fixtures__/gen';
import { ED25519_PROGRAM_ADDRESS } from '@explorer/decoder-ed25519';
import { PYTH_INSTRUCTIONS, PYTH_ORACLE_PROGRAM_IDS } from '@explorer/decoder-pyth';
import { OPEN_BOOK_PROGRAM_IDS } from '@explorer/decoder-serum';
import { getBase58Decoder } from '@solana/kit';
import { ZK_ELGAMAL_PROOF_PROGRAM_ADDRESS } from '@solana-program/zk-elgamal-proof';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { decodeInstructionFallback, getMcpRequestHandler, getTransactionInspector } from '../dependencies';

const inspector = vi.hoisted(() => ({
    createMcpRequestHandler: vi.fn(() => vi.fn()),
    createTransactionInspector: vi.fn(() => vi.fn()),
}));
vi.mock('@explorer/entity-inspector', () => inspector);

const PUBLISHER = gen.address(1);
const PRICE = gen.address(2);

function u16(value: number): number[] {
    return [value & 0xff, value >> 8];
}

function u32(value: number): number[] {
    const bytes = new Uint8Array(4);
    new DataView(bytes.buffer).setUint32(0, value, true);
    return [...bytes];
}

function u64(value: bigint): number[] {
    const bytes = new Uint8Array(8);
    new DataView(bytes.buffer).setBigUint64(0, value, true);
    return [...bytes];
}

function i64(value: bigint): number[] {
    const bytes = new Uint8Array(8);
    new DataView(bytes.buffer).setBigInt64(0, value, true);
    return [...bytes];
}

function lpString(value: string): number[] {
    const bytes = new TextEncoder().encode(value);
    return [bytes.length, ...bytes];
}

function pythInstruction(type: keyof typeof PYTH_INSTRUCTIONS, ...payload: number[][]) {
    const data = new Uint8Array([...u32(2), ...u32(PYTH_INSTRUCTIONS[type].index), ...payload.flat()]);
    return {
        accounts: [PUBLISHER, PRICE].map(address => ({ address, signer: false, writable: false })),
        data: getBase58Decoder().decode(data),
        programId: PYTH_ORACLE_PROGRAM_IDS.mainnet,
    };
}

describe('RPC endpoints of the inspector', () => {
    afterEach(() => {
        vi.unstubAllEnvs();
    });

    it('should give /mcp its own RPC, and give the explanation route the server RPC', async () => {
        vi.stubEnv('MAINNET_RPC_URL', 'https://server.rpc.address');
        vi.stubEnv('MCP_SOLANA_RPC_URL_MAINNET_BETA', 'https://mcp.rpc.address');

        await getMcpRequestHandler();
        await getTransactionInspector();

        expect(inspector.createMcpRequestHandler).toHaveBeenCalledWith(withMainnetRpc('https://mcp.rpc.address'));
        expect(inspector.createTransactionInspector).toHaveBeenCalledWith(withMainnetRpc('https://server.rpc.address'));
    });
});

function withMainnetRpc(url: string) {
    return expect.objectContaining({ rpcEndpoints: expect.objectContaining({ 'mainnet-beta': url }) });
}

describe('decodeInstructionFallback', () => {
    it('should decode a dispatcher-registered program into a JSON-safe payload', () => {
        const decoded = decodeInstructionFallback?.(
            pythInstruction('UpdatePriceNoFailOnError', u32(1), u32(0), i64(-12345n), u64(678n), u64(170_640_000n)),
        );

        expect(decoded).toEqual({
            info: {
                conf: 678,
                price: -12345,
                pricePubkey: PRICE,
                publishSlot: 170_640_000,
                publisherPubkey: PUBLISHER,
                status: 1,
            },
            program: 'pyth',
            type: 'UpdatePriceNoFailOnError',
        });
        expect(() => JSON.stringify(decoded)).not.toThrow();
    });

    it('should keep product attributes through the wire-format round trip', () => {
        const decoded = decodeInstructionFallback?.(
            pythInstruction(
                'UpdateProduct',
                lpString('symbol'),
                lpString('BTC/USD'),
                lpString('asset_type'),
                lpString('Crypto'),
            ),
        );

        expect(decoded?.type).toBe('UpdateProduct');
        expect(JSON.parse(JSON.stringify(decoded?.info))).toMatchObject({
            attributes: { asset_type: 'Crypto', symbol: 'BTC/USD' },
        });
    });

    it('should decode an ed25519 offsets table into plain numbers', () => {
        const decoded = decodeInstructionFallback?.({
            accounts: [],
            data: getBase58Decoder().decode(
                new Uint8Array([
                    1,
                    0,
                    ...u16(16),
                    ...u16(65535),
                    ...u16(80),
                    ...u16(65535),
                    ...u16(112),
                    ...u16(5),
                    ...u16(2),
                ]),
            ),
            programId: ED25519_PROGRAM_ADDRESS,
        });

        expect(decoded).toEqual({
            info: {
                signatures: [
                    {
                        messageDataOffset: 112,
                        messageDataSize: 5,
                        messageInstructionIndex: 2,
                        publicKeyInstructionIndex: 65535,
                        publicKeyOffset: 80,
                        signatureInstructionIndex: 65535,
                        signatureOffset: 16,
                    },
                ],
            },
            program: 'ed25519',
            type: 'Verify',
        });
    });

    it('should decode a zk-elgamal-proof verify instruction with its context accounts', () => {
        const decoded = decodeInstructionFallback?.({
            accounts: [PRICE, PUBLISHER].map(address => ({ address, signer: false, writable: false })),
            data: getBase58Decoder().decode(new Uint8Array([3, 10, 20, 30])),
            programId: ZK_ELGAMAL_PROOF_PROGRAM_ADDRESS,
        });

        expect(decoded).toEqual({
            info: {
                contextState: PRICE,
                contextStateAuthority: PUBLISHER,
                name: 'Verify Ciphertext-Commitment Equality',
                proofByteLength: 3,
            },
            program: 'zk-elgamal-proof',
            type: 'VerifyProof',
        });
    });

    it('should report a Serum instruction with no vendored layout by its name with empty info', () => {
        const decoded = decodeInstructionFallback?.({
            accounts: [],
            data: getBase58Decoder().decode(new Uint8Array([0, 7, 0, 0, 0])),
            programId: OPEN_BOOK_PROGRAM_IDS.mainnet,
        });

        expect(decoded).toEqual({ info: {}, program: 'serum', type: 'disableMarket' });
    });

    it('should return undefined for a program no slice handles', () => {
        const decoded = decodeInstructionFallback?.({
            accounts: [],
            data: '',
            programId: gen.address(3),
        });

        expect(decoded).toBeUndefined();
    });
});
