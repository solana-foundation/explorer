import { IdlVariant, type ProgramIdls } from '@entities/idl';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { EPOCH_STAKES_IDL, makeEpochStakesAccount } from '../../__fixtures__/epoch-stakes';
import { CodamaAccountCard } from '../CodamaAccountCard';

const idlState: ProgramIdls = { idls: [] };

vi.mock('@providers/cluster', () => ({ useCluster: () => ({ cluster: 'mainnet-beta', url: 'http://localhost' }) }));
vi.mock('@entities/idl', async importOriginal => ({
    ...(await importOriginal<typeof import('@entities/idl')>()),
    useProgramIdls: () => idlState,
}));

describe('CodamaAccountCard', () => {
    beforeEach(() => {
        idlState.idls = [
            {
                idl: EPOCH_STAKES_IDL,
                idlAddress: undefined,
                source: IdlVariant.ProgramMetadata,
                standard: 'Codama',
            },
        ];
    });

    it('should show the decoded fields under the program and account names', () => {
        render(<CodamaAccountCard account={makeEpochStakesAccount()} />);

        expect(screen.getByText('EpochStakesProgram: EpochStakes')).toBeInTheDocument();
        expect(screen.getByText('totalStake')).toBeInTheDocument();
        expect(screen.getByText('416717191152718848')).toBeInTheDocument();
        expect(screen.getByText('AQID')).toBeInTheDocument();
    });

    it('should keep a long bytes field collapsed until the user expands it', async () => {
        render(<CodamaAccountCard account={makeEpochStakesAccount({ entries: new Uint8Array(300) })} />);
        const base64 = 'A'.repeat(400);
        expect(screen.queryByText(base64)).not.toBeInTheDocument();

        await userEvent.click(screen.getByText('Expand'));

        expect(screen.getByText(base64)).toBeInTheDocument();
    });

    it('should show the loading card while the IDLs load', () => {
        idlState.idls = undefined;
        render(<CodamaAccountCard account={makeEpochStakesAccount()} />);

        expect(screen.getByText('Loading program IDL')).toBeInTheDocument();
    });

    it('should show an error when the program has no Codama IDL', () => {
        idlState.idls = [];
        render(<CodamaAccountCard account={makeEpochStakesAccount()} />);

        expect(screen.getByText('No Codama IDL with account types found')).toBeInTheDocument();
    });

    it('should show an error when the data does not match the IDL', () => {
        const account = { ...makeEpochStakesAccount(), data: { raw: new Uint8Array([1]) } };
        render(<CodamaAccountCard account={account} />);

        expect(
            screen.getByText('Failed to decode account data according to the public Codama IDL'),
        ).toBeInTheDocument();
    });
});
