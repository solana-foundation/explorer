import { gen } from '@__fixtures__/gen';
import { ED25519_PROGRAM_ADDRESS } from '@explorer/decoder-ed25519';
import { PYTH_INSTRUCTIONS, PYTH_ORACLE_PROGRAM_IDS } from '@explorer/decoder-pyth';
import { OPEN_BOOK_PROGRAM_IDS } from '@explorer/decoder-serum';
import { getBase58Decoder } from '@solana/kit';
import { ZK_ELGAMAL_PROOF_PROGRAM_ADDRESS } from '@solana-program/zk-elgamal-proof';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { bytes, concatBytes, fromUtf8, toLeBytes } from '@/app/shared/lib/bytes';

import { decodeInstructionFallback, getTransactionInspector } from '../server';

const inspector = vi.hoisted(() => ({ createTransactionInspector: vi.fn(() => vi.fn()) }));
vi.mock('@explorer/entity-inspector', () => inspector);

const PUBLISHER = gen.address(1);
const PRICE = gen.address(2);

function lpString(value: string): Uint8Array {
    const text = fromUtf8(value);
    return concatBytes(bytes([text.length]), text);
}

function pythInstruction(type: keyof typeof PYTH_INSTRUCTIONS, ...payload: Uint8Array[]) {
    const data = concatBytes(toLeBytes(2, 4), toLeBytes(PYTH_INSTRUCTIONS[type].index, 4), ...payload);
    return {
        accounts: [PUBLISHER, PRICE].map(address => ({ address, signer: false, writable: false })),
        data: getBase58Decoder().decode(data),
        programId: PYTH_ORACLE_PROGRAM_IDS.mainnet,
    };
}

describe('getTransactionInspector', () => {
    afterEach(() => {
        vi.unstubAllEnvs();
    });

    it('should read through the server RPC and not through the RPC of /mcp', async () => {
        vi.stubEnv('MAINNET_RPC_URL', 'https://server.rpc.address');
        vi.stubEnv('MCP_SOLANA_RPC_URL_MAINNET_BETA', 'https://mcp.rpc.address');

        await getTransactionInspector();

        expect(inspector.createTransactionInspector).toHaveBeenCalledWith(
            expect.objectContaining({
                rpcEndpoints: expect.objectContaining({ 'mainnet-beta': 'https://server.rpc.address' }),
            }),
        );
    });
});

describe('decodeInstructionFallback', () => {
    it('should decode a dispatcher-registered program into a JSON-safe payload', () => {
        const decoded = decodeInstructionFallback?.(
            pythInstruction(
                'UpdatePriceNoFailOnError',
                toLeBytes(1, 4),
                toLeBytes(0, 4),
                toLeBytes(-12345, 8),
                toLeBytes(678, 8),
                toLeBytes(170_640_000, 8),
            ),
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
                concatBytes(bytes([1, 0]), ...[16, 65535, 80, 65535, 112, 5, 2].map(value => toLeBytes(value, 2))),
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
