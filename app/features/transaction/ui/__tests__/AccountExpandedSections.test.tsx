import { SPL_TOKEN_PROGRAM_LABEL } from '@explorer/parsers';
import type { ParsedData } from '@providers/accounts';
import { render, screen } from '@testing-library/react';
import { TokenAccount, TokenAccountInfo } from '@validators/accounts/token';
import { create } from 'superstruct';
import { describe, expect, it, vi } from 'vitest';

import { Logger } from '@/app/shared/lib/logger';
import { NATIVE_MINT_ADDRESS } from '@/app/shared/model/token-program';

import { ParsedSection, TokenAccountSection } from '../AccountExpandedSections';

vi.mock('@components/common/Address', () => ({ Address: () => <span>address</span> }));

describe('ParsedSection', () => {
    const multisig = (info: object): ParsedData => ({
        parsed: create({ info, type: 'multisig' }, TokenAccount),
        program: SPL_TOKEN_PROGRAM_LABEL,
    });

    it('should parse the signers of a multisig account from RPC JSON', () => {
        render(
            <ParsedSection
                parsed={multisig({
                    isInitialized: true,
                    numRequiredSigners: 1,
                    numValidSigners: 1,
                    signers: [NATIVE_MINT_ADDRESS],
                })}
            />,
        );

        expect(screen.getByText('Signer 1')).toBeInTheDocument();
    });

    it('should log and show no token rows when the RPC JSON does not parse', () => {
        vi.mocked(Logger.error).mockClear();

        render(<ParsedSection parsed={multisig({ isInitialized: true })} />);

        expect(screen.queryByText('Required Signers')).not.toBeInTheDocument();
        expect(Logger.error).toHaveBeenCalledOnce();
    });
});

describe('TokenAccountSection', () => {
    const info = create(
        {
            isNative: true,
            mint: NATIVE_MINT_ADDRESS,
            owner: NATIVE_MINT_ADDRESS,
            rentExemptReserve: { amount: '2039280', decimals: 9, uiAmountString: '0.00203928' },
            state: 'initialized',
            tokenAmount: { amount: '1234500000000', decimals: 9, uiAmountString: '1234.5' },
        },
        TokenAccountInfo,
    );

    it('should show the token balance with thousands separators', () => {
        render(<TokenAccountSection info={info} />);

        expect(screen.getByText('1,234.5')).toBeInTheDocument();
    });

    it('should show the rent-exempt reserve of a wrapped SOL account, not its balance', () => {
        render(<TokenAccountSection info={info} />);

        expect(screen.getByText('◎0.00203928')).toBeInTheDocument();
    });

    it('should show the delegated amount of a wrapped SOL account in SOL', () => {
        const delegated = create(
            {
                ...info,
                delegate: NATIVE_MINT_ADDRESS,
                delegatedAmount: { amount: '500000000', decimals: 9, uiAmountString: '0.5' },
            },
            TokenAccountInfo,
        );

        render(<TokenAccountSection info={delegated} />);

        expect(screen.getByText('◎0.5')).toBeInTheDocument();
    });
});
