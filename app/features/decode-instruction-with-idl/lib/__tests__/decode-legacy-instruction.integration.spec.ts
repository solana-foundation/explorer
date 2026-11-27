import { type CodamaIdl } from '@entities/idl';
import { convertToCodama } from '@explorer/idl-decode/anchor';
import { PublicKey, TransactionInstruction } from '@solana/web3.js';
import { describe, expect, it } from 'vitest';

import devi51Legacy from '@/app/entities/idl/mocks/anchor/anchor-0.29.0-devi51mZmdwUJGU9hjN27vEz64Gps7uUefqxg27EAtH.json';

import { decodeInstructionWithIdl } from '../decode-instruction-with-idl';

// The master spec that built a real anchor Program from a legacy IDL to decode its instructions was
// removed; Anchor 0.30 can no longer build one from a pre-0.30 IDL. This is its equivalent on a real
// legacy fixture through the Codama path — no mocks, no `new Program()`.

const PROGRAM = 'devi51mZmdwUJGU9hjN27vEz64Gps7uUefqxg27EAtH';

const [convertError, root] = convertToCodama(devi51Legacy as Parameters<typeof convertToCodama>[0]);
if (convertError || !root) throw convertError ?? new Error('conversion produced no root');
// As the IDL reaches the UI: a Codama root that still carries the published legacy Anchor JSON.
const legacyConvertedIdl = { ...(root as unknown as CodamaIdl), legacyAnchorIdl: devi51Legacy } as unknown as CodamaIdl;

// Raydium CLMM `createAmmConfig`: the 8-byte anchor discriminator (sha256("global:create_amm_config")[:8],
// carried on the converted root) followed by index(u16), tickSpacing(u16), tradeFeeRate/protocolFeeRate/
// fundFeeRate(u32) — 16 zero bytes here, enough to decode the body.
const CREATE_AMM_CONFIG = new TransactionInstruction({
    data: Buffer.from([0x89, 0x34, 0xed, 0xd4, 0xd7, 0x75, 0x6c, 0x68, ...new Array(16).fill(0)]),
    keys: [],
    programId: new PublicKey(PROGRAM),
});

describe('legacy Anchor instruction decode (real fixture, no Program)', () => {
    it('should decode a legacy-program instruction through the converted Codama root', () => {
        const decode = decodeInstructionWithIdl(CREATE_AMM_CONFIG, legacyConvertedIdl, 'http://localhost');

        if (decode.kind !== 'codama') throw new Error(`expected the codama arm, got ${decode.kind}`);
        const last = decode.parsedIx.path.at(-1);
        expect(last?.kind === 'instructionNode' ? last.name : undefined).toBe('createAmmConfig');
    });
});
