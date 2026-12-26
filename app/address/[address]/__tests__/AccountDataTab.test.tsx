import { makeAccount } from '@entities/account/__fixtures__/account';
import { type AnchorIdl, type CodamaIdl, IdlVariant, type ProgramIdls } from '@entities/idl';
import anchorModernIdl from '@entities/idl/mocks/anchor/anchor-0.30.1-devi51mZmdwUJGU9hjN27vEz64Gps7uUefqxg27EAtH.json';
import referenceIdl from '@entities/idl/mocks/anchor/reference-0.29.json';
import codamaIdl from '@entities/idl/mocks/codama/codama-1.0.0-ProgM6JCCvbYkfKqJYHePx4xxSUSqJp7rh8Lyv7nk7S.json';
import { PMP_ADDRESS } from '@entities/pmp-account';
import { EPOCH_STAKES_IDL, makeEpochStakesAccount } from '@features/decode-account-with-idl/__fixtures__/epoch-stakes';
import type { Account } from '@providers/accounts';
import { PublicKey } from '@solana/web3.js';
import { act, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AccountDataTab } from '../AccountDataTab';

const idlState: ProgramIdls = { idls: [] };
const useProgramIdls = vi.fn((..._args: unknown[]) => idlState);

vi.mock('@providers/cluster', () => ({ useCluster: () => ({ cluster: 'mainnet-beta', url: 'http://localhost' }) }));
vi.mock('@/app/entities/idl/model/use-program-idls', () => ({
    useProgramIdls: (...args: unknown[]) => useProgramIdls(...args),
}));
vi.mock('@/app/shared/ui/navigation-tabs', () => ({
    NavigationTabLink: ({ title }: { title: string }) => <span>{title}</span>,
}));

const ANCHOR_WITH_ACCOUNTS = anchorModernIdl as unknown as AnchorIdl;
const ANCHOR_WITHOUT_ACCOUNTS = { ...anchorModernIdl, accounts: [] } as unknown as AnchorIdl;
const ANCHOR_WITHOUT_PROGRAM = referenceIdl as unknown as AnchorIdl;
const CODAMA = codamaIdl as unknown as CodamaIdl;

const ANCHOR_ACCOUNT = makeAccount({
    data: { raw: new Uint8Array([1, 2, 3]) },
    owner: new PublicKey(anchorModernIdl.address),
});
const EPOCH_STAKES_SOURCE = {
    idl: EPOCH_STAKES_IDL,
    idlAddress: undefined,
    source: IdlVariant.ProgramMetadata,
    standard: 'Codama',
} as const;

const renderTab = (account: Account = ANCHOR_ACCOUNT) => render(<AccountDataTab account={account} />);
// The Codama tab renders through `React.lazy`, so its presence or absence counts only once the chunk has loaded.
const settleLazyTab = () => act(() => vi.dynamicImportSettled());

describe('AccountDataTab', () => {
    beforeEach(() => {
        idlState.idls = [];
        useProgramIdls.mockClear();
    });

    it('should read the IDLs of the program', () => {
        renderTab();
        expect(useProgramIdls).toHaveBeenCalledWith(anchorModernIdl.address, 'http://localhost', 'mainnet-beta');
    });

    it('should show the Anchor Data tab when an Anchor-standard IDL declares account types', () => {
        idlState.idls = [
            { idl: CODAMA, idlAddress: undefined, source: IdlVariant.ProgramMetadata, standard: 'Codama' },
            { idl: ANCHOR_WITH_ACCOUNTS, idlAddress: undefined, source: IdlVariant.Anchor, standard: 'Anchor' },
        ];
        renderTab();
        expect(screen.getByText('Anchor Data')).toBeInTheDocument();
    });

    it('should show the Anchor Data tab when an Anchor-standard PMP IDL declares account types', () => {
        idlState.idls = [
            {
                idl: ANCHOR_WITH_ACCOUNTS,
                idlAddress: undefined,
                source: IdlVariant.ProgramMetadata,
                standard: 'Anchor',
            },
        ];
        renderTab();
        expect(screen.getByText('Anchor Data')).toBeInTheDocument();
    });

    it('should use the Anchor IDL account when the PMP IDL does not build a program', () => {
        idlState.idls = [
            {
                idl: ANCHOR_WITHOUT_PROGRAM,
                idlAddress: undefined,
                source: IdlVariant.ProgramMetadata,
                standard: 'Anchor',
            },
            { idl: ANCHOR_WITH_ACCOUNTS, idlAddress: undefined, source: IdlVariant.Anchor, standard: 'Anchor' },
        ];
        renderTab();
        expect(screen.getByText('Anchor Data')).toBeInTheDocument();
    });

    it('should hide the tab when the program has no IDL', () => {
        renderTab();
        expect(screen.queryByText('Anchor Data')).not.toBeInTheDocument();
    });

    it('should hide the tab when the Anchor-standard IDL declares no account types', () => {
        idlState.idls = [
            {
                idl: ANCHOR_WITHOUT_ACCOUNTS,
                idlAddress: undefined,
                source: IdlVariant.ProgramMetadata,
                standard: 'Anchor',
            },
        ];
        renderTab();
        expect(screen.queryByText('Anchor Data')).not.toBeInTheDocument();
    });

    it('should hide the tab when the Anchor-standard IDL with account types does not build a program', () => {
        idlState.idls = [
            { idl: ANCHOR_WITHOUT_PROGRAM, idlAddress: undefined, source: IdlVariant.Anchor, standard: 'Anchor' },
        ];
        renderTab();
        expect(screen.queryByText('Anchor Data')).not.toBeInTheDocument();
    });

    it('should show the Account Data tab when a Codama IDL describes the account', async () => {
        idlState.idls = [EPOCH_STAKES_SOURCE];
        renderTab(makeEpochStakesAccount());
        await settleLazyTab();
        expect(await screen.findByText('Account Data')).toBeInTheDocument();
        expect(screen.queryByText('Anchor Data')).not.toBeInTheDocument();
    });

    it('should show only the Anchor Data tab when the program has both kinds of IDL', async () => {
        idlState.idls = [
            EPOCH_STAKES_SOURCE,
            { idl: ANCHOR_WITH_ACCOUNTS, idlAddress: undefined, source: IdlVariant.Anchor, standard: 'Anchor' },
        ];
        renderTab(makeEpochStakesAccount());
        await settleLazyTab();
        expect(screen.getByText('Anchor Data')).toBeInTheDocument();
        expect(screen.queryByText('Account Data')).not.toBeInTheDocument();
    });

    it('should hide the tab when the Codama IDL does not describe the account', async () => {
        idlState.idls = [
            { idl: CODAMA, idlAddress: undefined, source: IdlVariant.ProgramMetadata, standard: 'Codama' },
        ];
        const { container } = renderTab();
        await settleLazyTab();
        expect(container).toBeEmptyDOMElement();
    });

    it.each([
        ['the account has no raw data', { ...makeEpochStakesAccount(), data: {} }],
        ['the account is empty', { ...makeEpochStakesAccount(), data: { raw: new Uint8Array() } }],
    ])('should hide the tab when %s', async (_, account) => {
        idlState.idls = [EPOCH_STAKES_SOURCE];
        const { container } = renderTab(account);
        await settleLazyTab();
        expect(container).toBeEmptyDOMElement();
    });

    it('should add no second tab for an account of the Program Metadata program', async () => {
        // An IDL that matches the account, so only the ownership check can hide the tab.
        const program = { ...EPOCH_STAKES_IDL.program, publicKey: PMP_ADDRESS };
        idlState.idls = [{ ...EPOCH_STAKES_SOURCE, idl: { ...EPOCH_STAKES_IDL, program } }];
        const { container } = renderTab({ ...makeEpochStakesAccount(), owner: new PublicKey(PMP_ADDRESS) });
        await settleLazyTab();
        expect(container).toBeEmptyDOMElement();
    });

    it('should hide the tab while the IDLs load', () => {
        idlState.idls = undefined;
        renderTab();
        expect(screen.queryByText('Anchor Data')).not.toBeInTheDocument();
    });
});
