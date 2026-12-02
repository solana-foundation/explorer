import { Keypair, PublicKey } from '@solana/web3.js';
import { create } from 'superstruct';
import { describe, expect, it } from 'vitest';

import { IX_STRUCTS, IX_TITLES, TokenInstructionType } from '../types';

const randomAddress = () => Keypair.generate().publicKey.toBase58();

describe('token instruction types: withdrawExcessLamports', () => {
    it('should be a recognized TokenInstructionType', () => {
        expect(() => create('withdrawExcessLamports', TokenInstructionType)).not.toThrow();
    });

    it('should expose a human-readable title', () => {
        expect(IX_TITLES.withdrawExcessLamports).toBe('Withdraw Excess Lamports');
    });

    it('should validate the single-authority RPC parsed shape', () => {
        const source = randomAddress();
        const destination = randomAddress();
        const authority = randomAddress();

        const parsed = create({ authority, destination, source }, IX_STRUCTS.withdrawExcessLamports);

        expect(parsed.authority).toBeInstanceOf(PublicKey);
        expect(parsed.authority?.toBase58()).toBe(authority);
        expect(parsed.destination.toBase58()).toBe(destination);
        expect(parsed.source.toBase58()).toBe(source);
        expect(parsed.multisigAuthority).toBeUndefined();
        expect(parsed.signers).toBeUndefined();
    });

    it('should validate the multisig RPC parsed shape', () => {
        const source = randomAddress();
        const destination = randomAddress();
        const multisigAuthority = randomAddress();
        const signers = [randomAddress(), randomAddress()];

        const parsed = create({ destination, multisigAuthority, signers, source }, IX_STRUCTS.withdrawExcessLamports);

        expect(parsed.multisigAuthority?.toBase58()).toBe(multisigAuthority);
        expect(parsed.signers?.map(s => s.toBase58())).toEqual(signers);
        expect(parsed.authority).toBeUndefined();
    });
});

describe('token instruction types: Token-2022 extension instructions', () => {
    // Shapes taken from the RPC's jsonParsed output for devnet tx WohmW2vS…, which rendered as Unknown.
    it('should recognise initializePausableConfig and initializeDefaultAccountState', () => {
        const mint = randomAddress();
        const authority = randomAddress();

        expect(() => create('initializePausableConfig', TokenInstructionType)).not.toThrow();
        expect(() => create('initializeDefaultAccountState', TokenInstructionType)).not.toThrow();

        const pausable = create({ authority, mint }, IX_STRUCTS.initializePausableConfig);
        expect(pausable.authority?.toBase58()).toBe(authority);
        expect(pausable.mint.toBase58()).toBe(mint);

        const state = create({ accountState: 'initialized', mint }, IX_STRUCTS.initializeDefaultAccountState);
        expect(state.accountState).toBe('initialized');
    });

    it('should give every instruction type a validator and a title', () => {
        for (const type of TokenInstructionType.schema ? Object.keys(TokenInstructionType.schema) : []) {
            expect(IX_STRUCTS).toHaveProperty(type);
            expect(IX_TITLES).toHaveProperty(type);
        }
    });
});

describe('token instruction types: RPC info', () => {
    const [mint, account, authority, source, destination, sysvar, permissionedBurnAuthority] = Array.from(
        { length: 7 },
        randomAddress,
    );
    const ciphertext = 'fn3cU1eeI9SHFrhLkTSfeWvjl6OMGuJWQm1u4vruzPjfAh08';
    const elGamalPubkey = 'rs7f33odvbnJ439sl+ODlqY+Io6Oedic3QnKmrc52xE=';
    const tokenAmount = { amount: '150', decimals: 2, uiAmount: 1.5, uiAmountString: '1.5' };
    const proofsInSysvar = {
        ciphertextValidityProofInstructionOffset: 2,
        equalityProofInstructionOffset: 1,
        instructionsSysvar: sysvar,
        rangeProofInstructionOffset: 3,
    };
    const proofsInContextStates = {
        ciphertextValidityProofContextStateAccount: randomAddress(),
        ciphertextValidityProofInstructionOffset: 0,
        equalityProofContextStateAccount: randomAddress(),
        equalityProofInstructionOffset: 0,
        rangeProofContextStateAccount: randomAddress(),
        rangeProofInstructionOffset: 0,
    };

    it.each<[keyof typeof IX_STRUCTS, Record<string, unknown>]>([
        ['applyPendingBurn', { mint, owner: authority }],
        [
            'confidentialBurn',
            { ...proofsInSysvar, destination, mint, newDecryptableAvailableBalance: ciphertext, owner: authority },
        ],
        [
            'confidentialMint',
            { ...proofsInContextStates, destination, mint, newDecryptableSupply: ciphertext, owner: authority },
        ],
        ['disableConfidentialTransferFeeHarvestToMint', { account, owner: authority }],
        ['enableConfidentialTransferFeeHarvestToMint', { account, multisigOwner: authority, signers: [source] }],
        ['harvestWithheldConfidentialTransferTokensToMint', { mint, sourceAccounts: [source, destination] }],
        [
            'initializeConfidentialMintBurnMint',
            { decryptableSupply: ciphertext, mint, supplyElGamalPubkey: elGamalPubkey },
        ],
        [
            'initializeConfidentialTransferFeeConfig',
            { authority, mint, withdrawWithheldAuthorityElGamalPubkey: elGamalPubkey },
        ],
        ['initializeMultisig2', { m: 2, multisig: account, signers: [source, destination] }],
        ['initializePermissionedBurnConfig', { authority, mint }],
        ['permissionedBurn', { account, amount: '150', authority, mint, permissionedBurnAuthority }],
        ['permissionedBurnChecked', { account, authority, mint, permissionedBurnAuthority, tokenAmount }],
        [
            'permissionedConfidentialBurn',
            {
                ...proofsInContextStates,
                account,
                authority,
                mint,
                newDecryptableAvailableBalance: ciphertext,
                permissionedBurnAuthority,
            },
        ],
        [
            'rotateConfidentialMintBurnSupplyElGamalPubkey',
            {
                instructionsSysvar: sysvar,
                mint,
                newSupplyElGamalPubkey: elGamalPubkey,
                owner: authority,
                proofInstructionOffset: 1,
            },
        ],
        ['transferCheckedWithFee', { authority, destination, feeAmount: tokenAmount, mint, source, tokenAmount }],
        ['unwrapLamports', { authority, destination, source }],
        ['updateConfidentialMintBurnDecryptableSupply', { mint, newDecryptableSupply: ciphertext, owner: authority }],
        ['updateTokenGroupAuthority', { group: account, newAuthority: null, updateAuthority: authority }],
        [
            'withdrawWithheldConfidentialTransferTokensFromAccounts',
            {
                feeRecipient: destination,
                mint,
                newDecryptableAvailableBalance: ciphertext,
                proofContextStateAccount: randomAddress(),
                proofInstructionOffset: 0,
                sourceAccounts: [source],
                withdrawWithheldAuthority: authority,
            },
        ],
        [
            'withdrawWithheldConfidentialTransferTokensFromMint',
            {
                feeRecipient: destination,
                instructionsSysvar: sysvar,
                mint,
                multisigWithdrawWithheldAuthority: authority,
                newDecryptableAvailableBalance: ciphertext,
                proofInstructionOffset: 1,
                signers: [source],
            },
        ],
    ])('should accept the RPC info of %s', (type, info) => {
        expect(() => IX_STRUCTS[type].create(info)).not.toThrow();
    });

    it.each<[keyof typeof IX_STRUCTS, Record<string, unknown>, string[]]>([
        [
            'confidentialMint',
            {
                ...proofsInSysvar,
                ciphertextValidityProofRecordAccount: randomAddress(),
                destination,
                equalityProofRecordAccount: randomAddress(),
                mint,
                newDecryptableSupply: ciphertext,
                owner: authority,
                rangeProofRecordAccount: randomAddress(),
            },
            ['ciphertextValidityProofRecordAccount', 'equalityProofRecordAccount', 'rangeProofRecordAccount'],
        ],
        [
            'rotateConfidentialMintBurnSupplyElGamalPubkey',
            {
                mint,
                newSupplyElGamalPubkey: elGamalPubkey,
                owner: authority,
                proofAccount: randomAddress(),
                proofInstructionOffset: 0,
            },
            ['proofAccount'],
        ],
        [
            'withdrawWithheldConfidentialTransferTokensFromAccounts',
            {
                feeRecipient: destination,
                instructionsSysvar: sysvar,
                mint,
                newDecryptableAvailableBalance: ciphertext,
                proofAccount: randomAddress(),
                proofInstructionOffset: 1,
                sourceAccounts: [source],
                withdrawWithheldAuthority: authority,
            },
            ['proofAccount'],
        ],
        [
            'withdrawWithheldConfidentialTransferTokensFromMint',
            {
                feeRecipient: destination,
                instructionsSysvar: sysvar,
                mint,
                newDecryptableAvailableBalance: ciphertext,
                proofInstructionOffset: 1,
                recordAccount: randomAddress(),
                withdrawWithheldAuthority: authority,
            },
            ['recordAccount'],
        ],
    ])('should parse the proof accounts that an older RPC sends for %s as addresses', (type, info, fields) => {
        const parsed: Record<string, unknown> = IX_STRUCTS[type].create(info);

        for (const field of fields) {
            expect(parsed[field]).toBeInstanceOf(PublicKey);
        }
    });
});

describe('token instruction types: tokenAmount', () => {
    const transferChecked = (tokenAmount: object) => ({
        destination: randomAddress(),
        mint: randomAddress(),
        source: randomAddress(),
        tokenAmount,
    });

    it('should parse the amount of a transferChecked to a bigint', () => {
        const parsed = create(
            transferChecked({ amount: '18446744073709551615', decimals: 6, uiAmountString: '18446744073709.551615' }),
            IX_STRUCTS.transferChecked,
        );

        expect(parsed.tokenAmount.amount).toBe(18446744073709551615n);
    });

    it.each([
        ['an amount that is not a digit string', { amount: '0x10', decimals: 6, uiAmountString: '0' }],
        ['negative decimals', { amount: '1', decimals: -1, uiAmountString: '0' }],
    ])('should reject a transferChecked with %s', (_, tokenAmount) => {
        expect(() => create(transferChecked(tokenAmount), IX_STRUCTS.transferChecked)).toThrow();
    });
});
